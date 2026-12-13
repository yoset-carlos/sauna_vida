> **S02:** Las referencias históricas a scripts PHP públicos están obsoletas. No los ejecutes; consulta [la guía S02](docs/seguridad-s02.md) y utiliza SSH y Artisan según corresponda.

# Guía de Despliegue Original: Monolito en Hosting Compartido (cPanel)

Esta guía explica detalladamente **cómo estaba estructurado y cómo se despliega el sistema en un solo hosting compartido** (monolito), donde el Frontend (React) y el Backend (Laravel) conviven en el mismo dominio (`saunavidasalud.com` o `bazareducando.com`) sin necesidad de subdominios o servidores independientes.

---

## 1. Estructura de Carpetas en el Servidor (cPanel)

En este modelo de despliegue, todo se ubica dentro de la carpeta raíz de tu sitio web en el hosting, que usualmente se llama **`public_html`**:

```text
public_html/ (Raíz del dominio, ej: saunavidasalud.com)
│
├── assets/                    # Archivos estáticos de React (CSS, JS)
├── index.html                 # Punto de entrada de la aplicación de React
├── .htaccess                  # [CRÍTICO 1] Redirecciones del frontend (React Router)
│
└── api/                       # Carpeta que contiene todo el backend (Laravel)
    ├── app/
    ├── bootstrap/
    ├── config/
    ├── database/
    ├── vendor/
    ├── .env                   # Variables de entorno de la base de datos
    ├── .htaccess              # [CRÍTICO 2] Redirecciona las peticiones a api/public/index.php
    │
    └── public/                # Carpeta pública de Laravel
        ├── index.php          # Punto de entrada de la API de Laravel
        └── .htaccess          # htaccess nativo de Laravel
```

---

## 2. Guía de Despliegue desde Cero (Hosting Vacío)

Si tu hosting está completamente limpio y vas a subir el sistema por primera vez, sigue este proceso paso a paso:

### Paso 1: Preparar los archivos en tu computadora
1.  **Frontend (React):**
    *   Entra a [frontend/.env.production](file:///c:/xampp/htdocs/saunavida/frontend/.env.production) y asegúrate de configurar la URL de producción correcta (ej. `VITE_API_BASE_URL=https://bazareducando.com/api` o `https://saunavidasalud.com/api`).
    *   En tu terminal local, entra a la carpeta `frontend/` y ejecuta: `npm run build`.
    *   Una vez termine, ve a la carpeta `frontend/dist/`. Selecciona todos los archivos de su interior (la carpeta `assets/`, el archivo `index.html`, etc.) y comprímelos en un archivo ZIP llamado `frontend.zip`.
2.  **Backend (Laravel):**
    *   Ve a tu carpeta local `backend/`.
    *   Elimina carpetas innecesarias como `node_modules/` (si existe) y archivos temporales de caché en `storage/framework/cache/`.
    *   Comprime toda la carpeta `backend/` completa (incluyendo `app`, `config`, `vendor`, etc.) en un archivo ZIP llamado `backend.zip`.

### Paso 2: Crear la Base de Datos en cPanel
1.  Entra al cPanel de tu hosting y ve a la sección **Bases de Datos MySQL** (MySQL Databases).
2.  Crea una base de datos nueva (ej. `bazaredu_saunavida`).
3.  Crea un nuevo usuario de base de datos con contraseña segura.
4.  Vincula el usuario a la base de datos recién creada marcando la opción de **Todos los privilegios** (All Privileges).

### Paso 3: Subir y descomprimir los archivos en el Hosting
1.  Entra al **Administrador de Archivos** de tu cPanel y navega a la carpeta raíz de tu sitio: **`public_html/`** (que debería estar vacía).
2.  **Subir el Frontend:**
    *   Sube el archivo `frontend.zip` directamente dentro de `public_html/`.
    *   Descomprímelo en ese mismo sitio. Verás aparecer archivos como `index.html` y la carpeta `assets/`.
    *   Elimina el archivo `frontend.zip`.
3.  **Subir el Backend:**
    *   Crea una carpeta nueva llamada **`api`** dentro de `public_html/` (quedando como `/public_html/api/`).
    *   Entra a la carpeta `/public_html/api/`.
    *   Sube el archivo `backend.zip` dentro de esta carpeta `api/`.
    *   Descomprímelo allí. Verás aparecer las carpetas `app/`, `config/`, `public/`, etc.
    *   Elimina el archivo `backend.zip`.

### Paso 4: Configurar las variables de entorno (.env) en el servidor
1.  Dentro de la carpeta `/public_html/api/`, busca el archivo llamado `.env` (si no existe, busca `.env.example` y renómbralo a `.env`).
2.  Edítalo y escribe los datos de la base de datos de producción que creaste en el **Paso 2**:
    ```env
    APP_NAME="Sauna Vida"
    APP_ENV=production
    APP_DEBUG=false
    APP_URL=https://bazareducando.com/api # (o saunavidasalud.com/api)

    DB_CONNECTION=mysql
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_DATABASE=bazaredu_saunavida
    DB_USERNAME=bazaredu_usuario
    DB_PASSWORD=contraseña_segura
    ```
3.  Guarda los cambios.

### Paso 5: Crear los archivos `.htaccess` de redirección
1.  **En la raíz (`public_html/`):** Crea un archivo llamado `.htaccess` y pega el código detallado en la **Sección 3.1**.
2.  **En la carpeta de la API (`public_html/api/`):** Crea otro archivo llamado `.htaccess` y pega el código detallado en la **Sección 3.2**.

### Paso 6: Importar la Base de Datos desde phpMyAdmin
1.  Abre tu phpMyAdmin local (`http://localhost/phpmyadmin`), selecciona la base de datos local y haz clic en **Exportar** para descargar el archivo `.sql`.
2.  En el cPanel de tu hosting, abre **phpMyAdmin**, selecciona tu base de datos de producción (`bazaredu_saunavida`) e **Importa** el archivo `.sql`.

### Paso 7: Limpiar caché y probar el sistema
1.  Visita en tu navegador: `https://bazareducando.com/api/limpiar_cache.php` (para asegurarte de que Laravel cargue la configuración limpia del archivo `.env`).
2.  Ingresa a tu dominio: `https://bazareducando.com`. ¡El login y todo el sistema cargarán y funcionarán a la perfección!

---

## 3. Los Archivos `.htaccess` (La Clave del Funcionamiento)

Al estar todo en el mismo servidor, Apache necesita saber qué peticiones son para la interfaz visual (React) y cuáles son para el backend (Laravel). Esto se resuelve con **dos archivos `.htaccess`**:

### 3.1. `.htaccess` de la Raíz (`public_html/`)
Este archivo asegura que si el usuario recarga la página en su navegador estando en una ruta como `/dashboard` o `/login`, el servidor no dé un error 404, sino que cargue la interfaz de React. Además, **ignora** la carpeta `api/` para no interferir con las peticiones de datos.

```apache
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  
  # 1. Ignorar la carpeta 'api' para que las peticiones al backend pasen de largo
  RewriteRule ^api/ - [L]
  
  # 2. Redirigir las demás rutas del frontend a index.html (React Router)
  RewriteRule ^index\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>
```

### 3.2. `.htaccess` del Backend (`public_html/api/`)
Como el archivo `index.php` de Laravel está dentro de `api/public/`, este archivo hace que cualquier petición que empiece por `/api` (ej: `/api/login`) sea redirigida internamente a `api/public/index.php` sin tener que escribir la palabra `public` en la URL.

```apache
<IfModule mod_rewrite.c>
    RewriteEngine On
    
    # Si la petición no es un archivo o carpeta real en el servidor...
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteCond %{REQUEST_FILENAME} !-d
    
    # Redirigir silenciosamente a la carpeta public/index.php
    RewriteRule ^(.*)$ public/index.php [L,QSA]
</IfModule>
```

---

## 4. Configuración del Frontend en Local antes de compilar

Para que el frontend de React sepa a dónde enviar las credenciales de inicio de sesión:

1.  Abre el archivo [frontend/.env.production](file:///c:/xampp/htdocs/saunavida/frontend/.env.production) en tu editor.
2.  Dado que el backend está en la subcarpeta `/api` del mismo dominio, la variable debe configurarse así:
    *   Si usas el dominio definitivo:
        ```env
        VITE_API_BASE_URL=https://saunavidasalud.com/api
        ```
    *   Si usas el dominio de pruebas:
        ```env
        VITE_API_BASE_URL=https://bazareducando.com/api
        ```
3.  Compila el frontend en tu computadora ejecutando:
    ```bash
    npm run build
    ```
4.  Esto generará una carpeta llamada **`dist`** en tu proyecto frontend. Los archivos dentro de `dist` son los que debes subir a la raíz `public_html/` de tu hosting.

---

## 5. Configuración del Backend en el Hosting

1.  Sube la carpeta `backend` completa de tu proyecto local a `public_html` del hosting y **renómbrala como `api`**.
2.  Configura el archivo `.env` dentro de `public_html/api/` con la conexión de base de datos de tu hosting:
    ```env
    APP_NAME="Sauna Vida"
    APP_ENV=production
    APP_DEBUG=false
    APP_URL=https://saunavidasalud.com/api   # (o bazareducando.com/api)

    DB_CONNECTION=mysql
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_DATABASE=nombreusuario_saunavida
    DB_USERNAME=nombreusuario_user
    DB_PASSWORD=contraseña_segura
    ```

---

## 6. Resumen de Pasos para Desplegar (Restablecimiento)

Si deseas restablecer el sistema a su estado original unificado, sigue este orden:

1.  **Limpiar la carpeta `public_html`:** Elimina cualquier archivo viejo del frontend, pero **conserva la carpeta `api`**.
2.  **Subir el Frontend:** Sube todo el contenido de la carpeta `frontend/dist/` compilada en tu PC directamente a `public_html/`.
3.  **Crear el `.htaccess` del Frontend:** Crea un archivo `.htaccess` en `public_html/` y pega el código del apartado **3.1**.
4.  **Verificar la carpeta `api`:** Asegúrate de que dentro de `public_html/api/` estén todas las carpetas de Laravel (`app`, `config`, `vendor`, `.env`, `public`, etc.).
5.  **Crear el `.htaccess` de la API:** Crea un archivo `.htaccess` dentro de `public_html/api/` y pega el código del apartado **3.2**.
6.  **Base de Datos:** Importa la base de datos SQL desde tu phpMyAdmin local al phpMyAdmin de tu hosting.

---

## 7. Flujo de Trabajo para Subir Nuevos Cambios (Local ➡️ Producción)

Cuando realices modificaciones, mejoras o correcciones en tu computadora local y necesites subirlas al hosting de producción, sigue estos pasos para no dañar el sistema operativo:

### A. Para Cambios en el Frontend (React)
1.  En la terminal de tu computadora local, entra a la carpeta `frontend/` y ejecuta:
    ```bash
    npm run build
    ```
2.  Una vez termine la compilación, entra a la carpeta `frontend/dist/`.
3.  **Comprime todo su contenido** (la carpeta `assets/`, `index.html`, etc.) en un archivo ZIP (ej. `frontend_cambios.zip`).
4.  Entra al **Administrador de Archivos** de tu cPanel.
5.  Ve a `public_html/`.
6.  **Elimina** la carpeta `assets/` y el archivo `index.html` viejo. 
    > [!WARNING]
    > **¡CUIDADO!** No elimines la carpeta `api/` ni el archivo `.htaccess` de la raíz.
7.  Sube el archivo `frontend_cambios.zip` a `public_html/`.
8.  Descomprímelo en el sitio. Elimina el archivo ZIP una vez extraído.

### B. Para Cambios en el Backend (Laravel)
Normalmente, los cambios que harás en el backend serán en controladores, modelos o rutas (`app/`, `routes/`, `config/`), por lo que **no es necesario subir todo el proyecto de nuevo**.

1.  En tu computadora local, selecciona **únicamente las carpetas que modificaste** (por ejemplo: `app/` y `routes/`).
    > [!WARNING]
    > **¡CUIDADO!** Nunca comprimas ni subas tu archivo `.env` local, ya que sobrescribirá las credenciales de base de datos de producción y romperá la web. Tampoco subas las carpetas `vendor/` ni `node_modules/` a menos que hayas instalado nuevos paquetes de Composer.
2.  Comprime esas carpetas modificadas en un archivo ZIP (ej. `backend_cambios.zip`).
3.  Entra al **Administrador de Archivos** de tu cPanel y ve dentro de `public_html/api/`.
4.  Sube el archivo `backend_cambios.zip` y descomprímelo. Confirma que deseas **sobrescribir** los archivos existentes. Elimina el archivo ZIP.
5.  **Limpiar la Caché de Laravel (Indispensable):**
    Dado que el hosting no tiene consola SSH, para que Laravel reconozca tus nuevos controladores, modelos o rutas modificadas debes vaciar su caché interna. Para ello:
    *   Abre tu navegador y visita la URL: `https://bazareducando.com/api/limpiar_cache.php` (o `saunavidasalud.com/api/limpiar_cache.php`).
    *   Este script ejecutará internamente la limpieza de caché de rutas y configuraciones de Laravel y verás un mensaje de éxito.

---

## 8. Solución de Problemas Comunes

### Error 404 en el Login (`/api/login`) o endpoints en producción
Si al subir el sistema e intentar iniciar sesión obtienes un error **`404 Not Found`** en la petición `POST /api/login` (generado por Laravel), esto se debe a un conflicto en el prefijo de las rutas dentro del backend.

**Causa:**
En `backend/app/Providers/RouteServiceProvider.php` existía una regla que removía el prefijo `'api'` para los dominios `bazareducando.com` y `www.bazareducando.com`:
```php
->prefix(in_array(request()->getHost(), ['bazareducando.com', 'www.bazareducando.com']) ? '' : 'api')
```
Al remover el prefijo, Laravel registraba la ruta del login como `/login` en lugar de `/api/login`, lo que generaba un 404 al intentar consumir `/api/login` desde el frontend compilado.

**Solución:**
Asegurar que el archivo [RouteServiceProvider.php](file:///c:/xampp/htdocs/saunavida/backend/app/Providers/RouteServiceProvider.php) en el hosting tenga configurado el prefijo `'api'` de forma fija para todos los hosts:
```php
Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/api.php'));
```
Una vez modificado el archivo en tu hosting (o habiendo subido la versión corregida), recuerda limpiar la caché del backend ingresando a:
👉 `https://bazareducando.com/api/limpiar_cache.php` (o `saunavidasalud.com/api/limpiar_cache.php`).

### Acceso Sin Conexión Automático al Modo de Emergencia (Service Worker)
Para evitar que el cajero deba realizar pasos técnicos complejos (como presionar F12 y copiar/pegar el JSON de Local Storage) cuando se abre el archivo `emergencia.html` de forma local (`file://`), hemos integrado un **Service Worker** en el frontend.

**Cómo funciona:**
1. Al usar la aplicación normalmente con conexión a internet, el navegador registra automáticamente el Service Worker (`sw.js`) en la raíz del dominio y descarga de fondo el archivo `/emergencia.html` en su memoria caché.
2. Si el servidor o el internet fallan por completo, el cajero puede ingresar directamente a la misma URL de siempre:
   👉 **`https://bazareducando.com/emergencia.html`** (o tu dominio correspondiente).
3. El Service Worker interceptará la petición de red fallida y cargará al instante el archivo `emergencia.html` desde la caché local del navegador.
4. **Ventaja Crítica:** Dado que la página se carga bajo el dominio oficial (y no como un archivo local `file://`), tiene acceso directo e inmediato al `localStorage` de ese dominio. Por ende, **el cajero verá a todos los clientes activos, consumos y llaves cargados automáticamente sin tener que copiar ni pegar ningún código**.

*Nota: La opción de pegar el JSON manualmente sigue estando visible en el pie de la tabla como un plan de respaldo secundario, por si el cajero necesita abrir el sistema en una computadora nueva que nunca antes se había conectado a la web.*

