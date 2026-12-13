> **S02:** Las referencias históricas a scripts PHP públicos están obsoletas. No los ejecutes; consulta [la guía S02](docs/seguridad-s02.md) y utiliza SSH y Artisan según corresponda.

# Flujo 12 — Modo sin conexión y contingencia

**El local tiene internet inestable.** Todo lo de este documento es deliberado, no
accidental: el sistema está construido para seguir funcionando cuando la red se cae.

## Las cuatro capas

```
1. Caché con marca de tiempo   src/utils/localCache.ts
2. Cola de pagos pendientes    src/utils/syncQueue.ts
3. Página de emergencia        public/emergencia.html + public/sw.js
4. Aviso de estado             src/hooks/useOffline.ts + OfflineBanner
```

---

## Capa 1 — Caché local

`src/utils/localCache.ts` guarda respuestas en `localStorage` con la clave
`saunavida_cache_*` y una marca de tiempo.

Los contextos recurren a él **ante un error de red**:

| Contexto | Qué cachea |
|---|---|
| `AuthContext` | El usuario, en `saunavida_cached_user` |
| `CajaContext` | `/caja/estado`, `/caja/balance` y `/visitas/activas` |

### La distinción que importa: fallo de red vs 401

| Situación | Qué hace el sistema |
|---|---|
| **Fallo de red** (la API no responde) | Usa el caché. La sesión sigue utilizable |
| **401 explícito** (el servidor rechaza el token) | El interceptor de axios **borra el token y redirige a `/login`** |

Confundir las dos cosas expulsaría a recepción cada vez que se cae internet. Por eso
`AuthContext` replica el usuario: para que un fallo de red no invalide la sesión.

### `CajaContext::refrescarEstado()`

Consulta **en paralelo** los tres endpoints, cachea cada respuesta y escribe el respaldo
de emergencia. Los componentes lo invocan después de cualquier acción que mueva dinero.

---

## Capa 2 — Cola de pagos sin conexión

`src/utils/syncQueue.ts`. La clave de `localStorage` es `pending_payments`.

```ts
interface PendingPayment {
    id: string;              // UUID temporal (crypto.randomUUID con respaldo)
    cliente_id: number;
    monto_total: number;
    medio_pago: 'efectivo' | 'yape' | 'mixto';
    monto_efectivo?: number | null;
    monto_yape?: number | null;
    visita_id?: number | null;
    cliente_nombre?: string;  // para mostrarlo en la interfaz
    fecha: string;            // ISO
}
```

### Al encolar un pago

```ts
queue.push(newPayment);
localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));

adjustLocalCashRegister(payment.monto_total);       // ajuste optimista del saldo
if (payment.visita_id) removeVisitaFromLocalCache(payment.visita_id);
```

Tres efectos inmediatos, sin esperar al servidor:

1. El pago queda en la cola.
2. **El saldo cacheado sube** de forma optimista, para que el cajero vea la cifra correcta.
3. **La visita desaparece de la lista de activas** cacheada, para que no se cobre dos veces.

### Al recuperar la conexión

Los pagos se reenvían **en orden** a `POST /pagos` y **se detiene en el primer fallo**,
para preservar el orden. Es lo correcto: si el pago #2 falla, reenviar el #3 dejaría la
cola desordenada y un hueco imposible de reconstruir.

### Límites conocidos

- Solo se encolan **pagos**. Ingresos de visita, consumos y ventas directas necesitan el
  servidor.
- El ajuste optimista del saldo es **local**: si el reenvío falla definitivamente, el
  saldo cacheado queda por encima del real hasta el siguiente refresco con conexión.
- No hay resolución de conflictos: si otro equipo cobró la misma cuenta mientras tanto,
  se registran dos pagos.

---

## Capa 3 — Página de emergencia

```
public/emergencia.html   página autónoma, sin dependencias
public/sw.js             service worker que la precachea
```

**Se sirve desde el dominio real** a propósito: así puede leer **el mismo `localStorage`**
que la aplicación, y mostrar el último saldo conocido, las visitas activas cacheadas y
los pagos pendientes cuando la API está totalmente caída.

Si se sirviera desde otro origen, el navegador le daría un `localStorage` distinto y la
página estaría vacía justo cuando más se necesita.

---

## Capa 4 — Aviso de estado

`src/hooks/useOffline.ts` y el componente `OfflineBanner` muestran el estado de
conectividad y, cuando hay pagos encolados, cuántos faltan por sincronizar.

---

## La ayuda también funciona sin conexión

`src/data/ayuda.ts` y `src/data/novedades.ts` son archivos **estáticos versionados en
git**, sin backend ni tabla, exactamente por esto: la ayuda tiene que poder leerse con la
API caída. Las capturas viven en `public/ayuda/`.

`AyudaModal.tsx` y `NovedadesModal.tsx` los leen directamente del bundle.

El aviso de novedades compara `APP_VERSION` (de `src/version.ts`) con
`localStorage['saunavida_version_vista']`. Si la clave no existe (equipo nuevo) **no** se
abre: solo se guarda la versión, para no recibir a alguien con un changelog el primer día.

---

## Scripts de reparación en producción

No hay SSH en el hosting compartido, así que hay tres scripts PHP alcanzables por URL:

| Script | Para qué |
|---|---|
| `backend/public/limpiar_cache.php` | Limpiar la caché de configuración y rutas de Laravel |
| `frontend/public/fix.php` | Reparación puntual |
| `frontend/public/diagnostico.php` | Diagnóstico del entorno |

**Son herramientas de producción, no de desarrollo.** En local se usan los comandos de
Artisan.

Conviene revisar qué exponen: son públicos por definición, igual que
[`GET /fix-caja`](../errores/registro-de-errores.md#a-02).

---

## Cómo probar el modo sin conexión

1. Abrir el dashboard con conexión y dejar que cargue (se llena el caché).
2. En Chrome DevTools → **Network** → **Offline**.
3. Comprobar que:
   - `OfflineBanner` avisa
   - el saldo y las visitas activas se siguen viendo (vienen del caché)
   - la sesión **no** te expulsa al login
4. Cobrar una cuenta → debe encolarse y ajustar el saldo local.
5. Abrir `/emergencia.html` → debe mostrar los mismos datos.
6. Volver a **Online** → los pagos encolados se reenvían en orden.
7. Verificar en la base que llegaron:

```sql
SELECT id, cliente_id, visita_id, monto_total, medio_pago, created_at
FROM pagos ORDER BY id DESC LIMIT 10;
```

### Prueba del caso 401 (que debe comportarse al revés)

1. Con conexión, borrar el token del servidor:
   ```sql
   DELETE FROM personal_access_tokens WHERE id = <el token de la sesión>;
   ```
2. Hacer cualquier acción en la interfaz.
3. **Debe** redirigir a `/login`, no usar el caché.

---

## Qué revisar en este flujo

| Punto | Riesgo |
|---|---|
| Un pago encolado que falla al reenviarse | El saldo local queda inflado hasta el siguiente refresco |
| Dos equipos cobrando la misma cuenta sin conexión | Se registran dos pagos; nadie lo detecta |
| El caché no expira | `localCache` guarda marca de tiempo, pero conviene confirmar si algo la comprueba |
| `emergencia.html` desactualizada | El service worker la precachea: hay que versionar `sw.js` al cambiarla |
| Los scripts `.php` públicos | Revisar qué información devuelven sin autenticación |

Ninguno de estos aparece en el registro de errores porque **no se probaron en ejecución**
en esta auditoría. Están anotados como zona a cubrir en
[pruebas/plan-de-pruebas.md](../pruebas/plan-de-pruebas.md).
