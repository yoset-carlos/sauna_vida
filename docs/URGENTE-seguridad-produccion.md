> **Procedimiento histórico, sustituido por S01 y S02:** no ejecutar los pasos de rotación ni los scripts PHP públicos mencionados en este documento. La rotación de APP_KEY requiere inventario de cifrado y recuperación comprobada; MySQL y Factiliza se rotan por etapas y con autorización. Consultar [seguridad S01](seguridad-s01.md), [diagnóstico S01](diagnostico-s01-credenciales.md) y [seguridad S02](seguridad-s02.md), utilizando SSH y Artisan según corresponda.

# ⚠️ Acciones de seguridad en producción

**Fecha:** 16 de agosto de 2026
**Servidor:** `https://saunavidasalud.com` (cPanel, hosting compartido)

Dos cosas que hay que resolver, en este orden.

---

# 1 · Rotar las credenciales expuestas — **HAZLO PRIMERO**

El contenido de `api/.env` de producción se pegó en una conversación de chat. Eso deja
tres secretos fuera de tu control:

| Secreto | Qué protege | Qué pasa si alguien lo tiene |
|---|---|---|
| `DB_PASSWORD` | La base de datos completa | Lee y modifica clientes, pagos, cajas — todo |
| `APP_KEY` | El cifrado de la aplicación | Puede descifrar y falsificar datos cifrados por Laravel |
| `FACTILIZA_TOKEN` | Tu cuenta de consulta de DNI | Consume tu saldo de consultas y consulta DNIs a tu nombre |

**No importa que la conversación sea privada.** Un secreto que salió de su sitio deja de
ser un secreto: pudo quedar en un registro, en una copia de seguridad o en el historial
de un servicio. Rotarlos cuesta 15 minutos; no rotarlos es una apuesta.

## 1.1 · Contraseña de la base de datos

1. cPanel → **Bases de datos MySQL**
2. En **Usuarios actuales**, busca `saunavid_manuel` → **Cambiar contraseña**
3. Genera una nueva con el botón de generar y **cópiala**
4. cPanel → **Administrador de archivos** → `public_html/api/.env`
5. Cambia la línea:
   ```
   DB_PASSWORD="la-nueva-contraseña"
   ```
   Con comillas dobles si tiene símbolos raros.
6. Guarda y abre `https://saunavidasalud.com/api/limpiar_cache.php`
7. Entra a la aplicación y comprueba que carga. Si no, la contraseña está mal escrita.

## 1.2 · APP_KEY

**Cuidado:** cambiar el `APP_KEY` invalida todo lo que Laravel tenga cifrado. En este
proyecto los tokens de sesión son de Sanctum y **no** dependen del `APP_KEY`, así que el
riesgo es bajo — pero avisa al personal de que puede que tenga que volver a entrar.

No hay SSH, así que se genera en local:

```bash
cd backend
php artisan key:generate --show
```

Copia lo que salga (empieza por `base64:`) y ponlo en `api/.env`:

```
APP_KEY=base64:loQueSalio...
```

Luego `https://saunavidasalud.com/api/limpiar_cache.php`.

## 1.3 · Token de Factiliza

1. Entra a tu cuenta en `https://factiliza.com`
2. Revoca el token actual y genera uno nuevo
3. Ponlo en `api/.env` en `FACTILIZA_TOKEN=`
4. `limpiar_cache.php`
5. Prueba: registra un ingreso buscando por un DNI que no exista en el sistema. Si trae el
   nombre, funciona.

> El mismo token está también en tu `backend/.env` local. Cámbialo ahí igual.

---

# 2 · `APP_DEBUG=true` en producción

**Confirmado:** el `.env` del servidor tiene

```
APP_ENV=production
APP_DEBUG=true        ← esto está mal
LOG_LEVEL=debug       ← esto también sobra
```

## Qué se ve con esto activo

Cualquiera que provoque un error en la aplicación —y provocar uno es tan fácil como pedir
una dirección que no existe— recibe **la traza completa**: la ruta absoluta de las
carpetas del servidor, la versión exacta de Laravel y de PHP, y **la consulta SQL entera
con los datos que llevaba dentro**.

En esta misma auditoría, un error de la aplicación devolvió literalmente:

```
"SQLSTATE[42S22]: Column not found: 1054 Unknown column 'stock' in 'SET'
 (SQL: update `productos` set `stock` = `stock` + 1 … where `id` = 53)"
"file": "C:\\xampp\\htdocs\\saunavida\\backend\\vendor\\laravel\\framework\\src\\…"
```

En producción eso sería el nombre de usuario del hosting, la estructura de carpetas y
datos reales de clientes. Es el punto de partida de cualquier intento de ataque dirigido.

## Cómo arreglarlo

1. cPanel → **Administrador de archivos** → `public_html/api/.env`
2. Cambia estas dos líneas:
   ```
   APP_DEBUG=false
   LOG_LEVEL=error
   ```
3. Guarda
4. Abre `https://saunavidasalud.com/api/limpiar_cache.php`
5. Comprueba que la aplicación sigue funcionando

**El detalle de los errores no se pierde:** sigue escribiéndose en
`public_html/api/storage/logs/laravel.log`, que es donde debe estar. Se lee desde el
Administrador de archivos de cPanel.

## Ya está blindado por código

Aunque `APP_DEBUG` vuelva a quedarse en `true` por descuido en un despliegue futuro,
`app/Exceptions/Handler.php` ahora impide que salga el detalle:

```php
// Si APP_ENV es 'production', un error 500 responde solo:
{ "message": "Ocurrió un error en el servidor. Si se repite, avisa al administrador." }
```

Los mensajes de negocio (4xx) siguen llegando enteros, porque están escritos para que el
cajero los entienda. Lo cubren 4 pruebas en `tests/Feature/SeguridadProduccionTest.php`.

**Aun así, corrige el `.env`.** El blindaje es una segunda barrera, no un sustituto: con
`APP_DEBUG=true` Laravel sigue guardando más información de la necesaria y desactiva
optimizaciones.

---

# 3 · Para que no vuelva a pasar

## El `.env` nunca se comparte

Si necesitas que alguien revise la configuración, pega el archivo **quitando los valores**:

```
DB_PASSWORD=***
APP_KEY=***
FACTILIZA_TOKEN=***
```

Con eso se puede diagnosticar cualquier problema de configuración. Los valores no hacen
falta para nada.

## Lista de comprobación al desplegar

Antes de dar por terminado un despliegue, en `api/.env`:

- [ ] `APP_ENV=production`
- [ ] `APP_DEBUG=false`
- [ ] `LOG_LEVEL=error`
- [ ] `DB_PASSWORD` es la del servidor, no la de local
- [ ] Visitar `api/limpiar_cache.php`
- [ ] Entrar a la aplicación y hacer un ingreso de prueba

## Revisar los scripts públicos

Estos tres archivos son alcanzables por cualquiera desde internet:

```
public_html/api/limpiar_cache.php
public_html/fix.php
public_html/diagnostico.php
```

Existen porque el hosting no tiene SSH, y son útiles. Pero conviene comprobar qué
devuelve cada uno a un visitante cualquiera; `diagnostico.php`, por el nombre, es el
candidato a contar de más. Si muestra rutas, versiones o configuración, ponle una clave:

```php
if (($_GET['clave'] ?? '') !== 'una-clave-larga-y-random') {
    http_response_code(404);
    exit;
}
```

## Ya corregido en esta ronda

- **`GET /fix-caja` se eliminó.** Era una dirección **sin contraseña** que ejecutaba un
  borrado sobre `movimientos_caja` y mostraba el arqueo del turno. Estaba disponible en
  `https://saunavidasalud.com/api/fix-caja` para cualquiera que la conociera.
- **El login ya no se puede forzar a base de intentos.** Se bloquea tras 6 fallos por
  usuario, y entrar bien nunca bloquea (importante: todas las terminales del local salen
  por la misma IP).
- **La lista de usuarios ya no es visible para recepción.**
