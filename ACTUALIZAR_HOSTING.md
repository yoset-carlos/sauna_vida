> **S02:** Las referencias históricas a scripts PHP públicos están obsoletas. No los ejecutes; consulta [la guía S02](docs/seguridad-s02.md) y utiliza SSH y Artisan según corresponda.

# Qué subir al hosting

Comparación entre **lo que hay hoy en GitHub** (`origin/main`, commit `9f76cb7d`) y **lo que
hay en esta computadora** (`d0ea8539`). Como el hosting está igual que GitHub, esto es
exactamente lo que falta actualizar.

> **Aviso**: los 4 commits de abajo **todavía no están en GitHub**. Están solo en la rama
> local `ui/compactar-clientes-y-code-splitting`. Conviene subirlos también (`git push`)
> para no perderlos, pero eso es aparte del despliegue.

## Lo que cambió

```
d0ea8539  refactor(ingreso): llaves protagonistas, desglose de cobro y componentes propios
e9401d95  feat(ingreso): rediseñar el modal de nuevo ingreso para registro rapido
5bf36914  perf(caja): historial en 5 consultas y contadores de sala sin ambiguedad
2c5d7f40  feat(ui): compactar cabecera de Clientes y dividir el bundle
```

Hay cambios **de las dos partes**: frontend y backend. Los dos hay que actualizarlos.

---

# 1. BACKEND — subir 2 archivos

Van tal cual, sin compilar nada:

| Archivo local | Destino en el hosting |
|---|---|
| `backend/app/Http/Controllers/Api/CajaController.php` | `public_html/api/app/Http/Controllers/Api/CajaController.php` |
| `backend/app/Services/CajaService.php` | `public_html/api/app/Services/CajaService.php` |

**Después de subirlos, obligatorio limpiar la caché de Laravel** (el hosting no tiene SSH).
Sin este paso, Laravel sigue usando los controladores viejos y no verás ningún cambio.

### Dónde está el archivo que limpia la caché

El script existe, pero **no está en la raíz de `api/`**, sino dentro de `public/`:

```
en tu PC:       backend/public/limpiar_cache.php
en el hosting:  public_html/api/public/limpiar_cache.php
```

Ya está subido desde el primer despliegue: **no hace falta volver a subirlo**.

### Cuál URL abrir

Depende del `.htaccess` que tenga tu carpeta `api/`. Prueba esta primero:

👉 `https://saunavidasalud.com/api/limpiar_cache.php`

Si sale **404 o "not found"**, entonces prueba esta otra:

👉 `https://saunavidasalud.com/api/public/limpiar_cache.php`

Una de las dos funciona seguro. Sabrás que salió bien porque aparece el mensaje
**"¡Limpieza Profunda Realizada!"**.

### Si ninguna de las dos funciona

Se puede hacer a mano desde el Administrador de Archivos de cPanel, que hace exactamente lo
mismo: entrar a `public_html/api/bootstrap/cache/` y **borrar estos archivos** (los que
existan; Laravel los regenera solo):

```
config.php
routes-v7.php
packages.php
services.php
events.php
```

Borrar esos archivos es seguro: son caché, no configuración.

> ⚠️ **No subas `backend/.env`**. Sobrescribiría las credenciales de la base de datos de
> producción y tumbaría la web.

---

# 2. FRONTEND — recompilar y subir el resultado

Los archivos `.tsx` **no se suben nunca**: el navegador no los entiende. Hay que compilarlos
primero y subir lo que sale en `frontend/dist/`.

### Paso 1 — compilar en tu PC

```bash
cd frontend
npm run build
```

### Paso 2 — borrar lo viejo en el hosting

En `public_html/`, **borrar la carpeta `assets/` completa** y el `index.html`.

> Esto es importante en esta actualización: el `vite.config.ts` cambió (ahora divide el
> código en varios archivos), así que los nombres de los archivos son distintos. Si no
> borras la carpeta vieja, quedan archivos huérfanos ocupando espacio y puede quedar
> mezclado código viejo con nuevo.

> ⚠️ **NO borres la carpeta `api/`** ni el archivo `.htaccess` de la raíz.

### Paso 3 — subir lo nuevo

Comprimir **el contenido** de `frontend/dist/` en un ZIP, subirlo a `public_html/` y
descomprimir ahí mismo. Debe quedar:

```
public_html/
├── index.html          ← nuevo
├── assets/             ← nueva, con los archivos de abajo
├── emergencia.html
├── sw.js
├── logo-sauna.jpg
├── images/
├── .htaccess           ← NO tocar
└── api/                ← NO tocar (salvo los 2 archivos del punto 1)
```

### Archivos que genera el build

| Archivo | Qué es |
|---|---|
| `index.html` | punto de entrada (cambió: apunta a los archivos nuevos) |
| `assets/index-*.js` | la aplicación |
| `assets/index-*.css` | los estilos |
| `assets/vendor-*.js` | React y el router (nuevo: se separó para que el navegador lo reutilice) |
| `assets/gsap-*.js` | animaciones (nuevo, separado) |
| `assets/ReportesModulo-*.js` | pantalla de Reportes (nuevo: ahora carga solo al abrirla) |
| `assets/ActaCierreModal-*.js` | acta de cierre (nuevo: carga solo al abrirla) |
| `assets/jspdf.plugin.autotable-*.js`, `assets/index.es-*.js`, `assets/purify.es-*.js`, `assets/html2canvas.esm-*.js` | generación de PDF |

Los nombres llevan un código aleatorio que **cambia en cada compilación** — no los copies de
esta tabla, usa los que aparezcan en tu carpeta `dist/` después de compilar.

> El archivo `dist/assets.zip` que verás ahí es de una subida anterior; no hace falta.

---

# 3. Comprobar que quedó bien

1. Entrar a `https://saunavidasalud.com` y hacer **Ctrl + F5** (recarga forzada, para que el
   navegador no use la versión vieja en caché).
2. Iniciar sesión.
3. Revisar que se vea lo nuevo:
   - la barra de navegación ahora está **a la izquierda** (se ensancha al pasar el mouse)
   - arriba están las acciones rápidas con sus teclas: **F1** buscar llave, **F2** venta
     rápida, **F3** nuevo ingreso, **F4** gasto
   - en **Clientes**, el selector **Columnas 2 / 3 / 4** a la derecha de las pestañas
4. Abrir la pestaña **Cajas** y ver que el historial carga bien (ahí están los cambios de
   backend).

Si el punto 4 falla o algo de caja sale mal, casi seguro faltó limpiar la caché:
vuelve al punto 1 y repite la limpieza.

---

# Resumen corto

```
1. Subir 2 archivos .php a public_html/api/app/...
2. Limpiar caché:  api/limpiar_cache.php
                   (si da 404 → api/public/limpiar_cache.php)
                   (si tampoco → borrar a mano api/bootstrap/cache/*.php)
3. npm run build en tu PC
4. Borrar assets/ e index.html viejos de public_html/
5. Subir el contenido de dist/ a public_html/
6. Ctrl + F5 y probar
```
