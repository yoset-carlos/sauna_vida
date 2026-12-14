# S06 — E07: Informe de actualización por versión de Laravel

- **Rama de trabajo:** `migracion_laravel` (solo local, sin `push` ni despliegue).
- **Base de pruebas:** `saunavida_ci` (sintética aislada sobre `10.11.18-MariaDB`; la base operativa real `saunavida` no se toca).

---

## Fase F03 — Transición Laravel 10.50.2 → Laravel 11.57.2 (PHP 8.3.30)

### 1. Versiones principales resultantes en `composer.lock`

| Paquete | Antes (F02 / L10) | Después (F03 / L11) | Acción |
|---|---|---|---|
| `php` (declarado / efectivo) | `^8.1` (`8.3.30`) | `^8.2` (`8.3.30`) | Subida de restricción mínima requerida por Laravel 11. |
| `laravel/framework` | `10.50.2` | `v11.57.2` | Actualización mayor del framework conservando estructura tradicional (`Http\Kernel`, `Console\Kernel`, `Exceptions\Handler`). |
| `laravel/sanctum` | `v3.3.3` | `v4.4.0` | Actualización mayor compatible con Laravel 11+ y sesiones SPA S03/S04. |
| `nesbot/carbon` | `2.73.0` | `3.15.2` | Resuelto automáticamente a Carbon 3 (compatible con Laravel 11 y requisito de Laravel 12/13). |
| `nunomaduro/collision` | `v7.12.0` | `v8.5.0` | Actualización mayor requerida (`7.x` entra en conflicto con `laravel/framework >= 11.0`). |
| `guzzlehttp/guzzle` | `7.10.0` | `7.18.0` | Resuelve los 14 avisos de seguridad previos de Guzzle (`^7.8`). |
| `laravel/pint` | `v1.20.0` | `v1.32.3` | Resuelve el aviso `medium` de `1.20.0`. |
| `symfony/*` | `v6.4.32–6.4.34` | `v7.4.17–7.4.26` | Resuelve los 17 avisos de seguridad de Symfony 6.4. |
| `league/commonmark` | `2.8.0` | `2.10.12` | Resuelve los 17 avisos de seguridad de CommonMark `2.8.0`. |
| `phpunit/phpunit` | `10.5.63` | `10.5.67` | Parche compatible mantenido para aislar la transición del framework. |
| `laravel/sail` | `v1.53.0` | **Retirado** | `0` usos y sin `docker-compose.yml` (`D03-CA05`). |
| `spatie/laravel-ignition` | `2.9.1` | **Retirado** | `0` usos, API pura JSON y bloqueante para Laravel 13 (`D03-CA05`). |

### 2. Incompatibilidades detectadas y soluciones aplicadas (`D01-CA08`)

1. **Sanctum 4 — clave de middleware CSRF en `backend/config/sanctum.php`:**
   - *Hallazgo:* Sanctum 4 renombró `middleware.verify_csrf_token` a `middleware.validate_csrf_token`.
   - *Solución:* se actualizó la clave en `backend/config/sanctum.php` apuntando a `App\Http\Middleware\VerifyCsrfToken::class`, preservando la emisión selectiva de cookie (`IniciarSesionSpa::debeEmitirCookie()`) de S03/S04.
   - *Migraciones Sanctum:* verificado que `2019_12_14_000001_create_personal_access_tokens_table.php` ya reside en `backend/database/migrations/`.
2. **Registro duplicado en `backend/app/Providers/EventServiceProvider.php` (`D04-CA02`):**
   - *Hallazgo:* en Laravel 11 el `EventServiceProvider` base del framework registra por defecto `SendEmailVerificationNotification` sobre `Registered::class`.
   - *Solución:* se retiró el mapeo redundante de `App\Providers\EventServiceProvider::$listen` conservando la clase dentro de la estructura tradicional hasta F07.
3. **Bloqueo de Composer 2.9 (`audit.block-insecure`) sobre Laravel 11 post-EOL:**
   - *Hallazgo:* a diciembre de 2026, Laravel 11 (`v11.57.2`) ya superó su ventana de soporte de seguridad y acumula 35 avisos `PKSA-*` corregidos únicamente en `12.60+..12.77+` y `13.10+..13.46+`. Composer 2.9 bloquea por defecto la resolución de versiones con avisos activos.
   - *Solución:* en lugar de desactivar `block-insecure` globalmente (lo que habría dejado sin control al resto de paquetes), se acotaron en `config.audit.ignore` exclusivamente esos 35 identificadores `PKSA-*` para este paso intermedio local (`D01-CA10`: prohibido desplegar versiones intermedias). Como resultado, **los otros 13 paquetes con vulnerabilidades pasaron de 62 avisos a 0 avisos**, y `config.audit.ignore` se retirará por completo en **F04** al pasar a Laravel `12.77+`.

### 3. Evidencia de verificación al cierre de F03 (`D01-CA03`, `D01-CA04`, `D09-CA04`)

- `php artisan --version`: `Laravel Framework 11.57.2`
- `composer validate --strict`: `./composer.json is valid` (`0`)
- `composer check-platform-reqs`: `19/19` requisitos en `success` (PHP `8.3.30`)
- `php vendor/bin/phpunit` (sobre `saunavida_ci` aislada): **198 pruebas (Unit + Feature), 1123 aserciones, 0 errores, 0 fallos, 11 omitidas** (`20.39 s`, `54 MB` — mejora frente a `28.18 s` en Laravel 10).
- Controles S01–S05 y frontend:
  - `node scripts/probar-archivos-publicos.mjs`: OK (`0`)
  - `node scripts/probar-almacenamiento.mjs`: OK (`0`)
  - `node scripts/validate-session-storage.mjs`: OK (`0`)
  - `php scripts/generar-permisos.php --check`: `Catálogo PHP y TypeScript coincidentes (95 códigos)` (`0`)
  - `npm run lint --prefix frontend`: OK (`0`)

---

## Fase F04 — Transición Laravel 11.57.2 → Laravel 12.77.0 y Carbon 3 (PHP 8.3.30)

### 1. Versiones principales resultantes en `composer.lock`

| Paquete | Antes (F03 / L11) | Después (F04 / L12) | Acción |
|---|---|---|---|
| `laravel/framework` | `v11.57.2` | `v12.77.0` | Actualización mayor a Laravel 12 con soporte de seguridad vigente. |
| `laravel/sanctum` | `v4.4.0` | `v4.5.0` | Actualización menor compatible con Laravel 12. |
| `nesbot/carbon` | `3.15.2` | `3.15.2` | Verificación integral de Carbon 3 y zona `America/Lima`. |
| `nunomaduro/collision` | `v8.5.0` | `v8.9.6` | Actualización compatible con Laravel 12 y PHPUnit 11. |
| `phpunit/phpunit` | `10.5.67` | `11.5.58` | Subida a PHPUnit 11 eliminando las anotaciones docblock deprecadas. |
| `config.audit.ignore` | `35` IDs temporales de L11 | **Eliminado (`0` ignorados)** | `composer audit --locked` arroja **0 vulnerabilidades** en todo el árbol. |

### 2. Revisiones de compatibilidad, Carbon 3 y soluciones aplicadas (`D01-CA05`, `D01-CA06`, `D05-CA01..03`)

1. **Retiro completo de `config.audit.ignore`:**
   - Al pasar a `laravel/framework v12.77.0`, se eliminó la excepción temporal de F03 en `backend/composer.json`. `composer audit --locked` reporta `No security vulnerability advisories found` (bajada de **98 avisos en F02 a 0 avisos reales y 0 ignorados en F04**).
2. **Verificación de Carbon 3, zona horaria `America/Lima` y temporizadores (`D05-CA01..03`):**
   - `backend/config/app.php` mantiene `'timezone' => 'America/Lima'`.
   - `Illuminate\Support\Carbon::serializeUsing(...)` en `AppServiceProvider` probado bajo `error_reporting(E_ALL)`: serializa en formato `Y-m-d H:i:s` sin avisos ni deprecaciones, preservando el contrato JSON con React.
   - `isoFormat('ddd')` en español y `timestamp * 1000` (entero en ms para temporizadores de ducha de 15 min) verificados sin desviación.
   - En `backend/app/Http/Controllers/Api/DashboardController.php` (`duchas_activas`), se generalizó la comprobación `instanceof \Carbon\Carbon` a `instanceof \Carbon\CarbonInterface` para admitir indistintamente instancias mutables e inmutables de Carbon 3.
   - Verificado que no existen llamadas `diffIn*` afectadas por el cambio de signo/flotantes de Carbon 3 ni usos de `HasUuids` afectados por el cambio a UUIDv7 de Laravel 12, y que `config/filesystems.php` conserva `'root' => storage_path('app')` explícito en el disco `local`.
3. **Eliminación de deprecaciones en PHPUnit 11 (preparación para PHPUnit 12 en F06):**
   - Migradas las 3 anotaciones docblock `@dataProvider` en `tests/Feature/AuthTest.php` y `tests/Feature/EndpointsRotosTest.php` al atributo nativo `#[DataProvider('...')]`, dejando `0` deprecaciones de PHPUnit.

### 3. Evidencia de verificación al cierre de F04 (`D01-CA05`, `D01-CA06`, `D09-CA04`)

- `php artisan --version`: `Laravel Framework 12.77.0`
- `composer validate --strict`: `./composer.json is valid` (`0`)
- `composer audit --locked`: `No security vulnerability advisories found.` (`0`)
- `composer check-platform-reqs`: `19/19` requisitos en `success` (PHP `8.3.30`)
- `php vendor/bin/phpunit --display-warnings --display-deprecations --display-phpunit-deprecations` (sobre `saunavida_ci` aislada): **198 pruebas, 1123 aserciones, 0 errores, 0 fallos, 0 warnings, 0 deprecaciones, 11 omitidas** (`23.87 s`, `56 MB`).
- Controles S01–S05 (`probar-archivos-publicos.mjs`, `probar-almacenamiento.mjs`, `validate-session-storage.mjs`, `generar-permisos.php --check`) y `npm run lint --prefix frontend`: todos en verde (`0`).

---

## Fase F05 — Transición PHP 8.3.30 → PHP 8.5.13 sobre Laravel 12.77.0

- Restricción en `backend/composer.json` actualizada a `"php": "^8.5"` y workflow `.github/workflows/seguridad-sesiones.yml` alineado a `php-version: '8.5'`.
- Corregida la deprecación de PHP 8.5 `PDO::MYSQL_ATTR_SSL_CA` → `\Pdo\Mysql::ATTR_SSL_CA` en `backend/config/database.php`.
- `composer check-platform-reqs` (`19/19` en `8.5.13`), `composer audit --locked` (`0` avisos) y PHPUnit `11.5.58` sobre `PHP 8.5.13`: **198 pruebas, 1123 aserciones, 0 errores, 0 fallos, 0 deprecaciones, 11 omitidas** (`19.54 s`, `24.00 MB`). Detalle completo en `docs/s06-e03-compatibilidad-php85.md` (**E03**).

---

## Fase F06 — Transición Laravel 12.77.0 → Laravel 13.46.0 y PHPUnit 12 (PHP 8.5.13)

### 1. Versiones principales resultantes en `composer.lock`

| Paquete | Antes (F05 / L12) | Después (F06 / L13) | Acción |
|---|---|---|---|
| `laravel/framework` | `v12.77.0` | `v13.46.0` | Versión objetivo de S06. |
| `laravel/tinker` | `v2.11.1` | `v3.2.0` | Requerido (`2.x` solo admite `illuminate/* <= 12`). |
| `phpunit/phpunit` | `11.5.58` | `12.5.48` | Subida mayor; sin deprecaciones gracias a los atributos `#[DataProvider]` de F04. |
| `symfony/*` | `v7.4.x / v8.1–8.2` | `v8.2.1` | Resolución automática de Laravel 13. |
| `brick/math` | `0.14.8` | `1.0.0` | Resolución automática. |
| `laravel/sanctum` | `v4.5.0` | `v4.5.0` | Compatible sin cambios. |
| `composer audit --locked` | `0` avisos | `0` avisos | Sin vulnerabilidades. |

### 2. Revisión de excepciones, sesiones, serialización y CSRF (`D06-CA03`, `D06-CA04`, `D01-CA08`)

1. **Excepciones:** `App\Exceptions\Handler` (respuestas JSON 401/403/422/429 y 5xx sin detalle en producción) se mantiene y las pruebas `SeguridadProduccionTest` y `AuthTest` siguen en verde.
2. **Sesiones y serialización:** sesiones `database` (S04), cifrado de cookies y `Carbon::serializeUsing` sin cambios de comportamiento; `SesionSeguraTest`, `ConcurrenciaSesionTest` y `ContinuidadSesionTest` aprueban.
3. **CSRF — hallazgo crítico para S04 (`D06-CA04`):**
   - *Hallazgo:* en Laravel 13 `Illuminate\Foundation\Http\Middleware\VerifyCsrfToken` quedó **deprecado** y pasó a ser un alias de `PreventRequestForgery`. Ese middleware acepta como válida cualquier solicitud con la cabecera `Sec-Fetch-Site: same-origin` **sin comprobar el token CSRF** (`hasValidOrigin()`), lo que debilitaría la garantía de S04 («CSRF real en navegador») para clientes que envían esa cabecera.
   - *Solución:* `backend/app/Http/Middleware/VerifyCsrfToken.php` ahora extiende `PreventRequestForgery` y sobreescribe `hasValidOrigin()` para devolver siempre `false`, forzando la validación del token en toda mutación. Se conserva la emisión selectiva de la cookie `XSRF-TOKEN` (`IniciarSesionSpa::debeEmitirCookie()`).
   - *Prueba nueva:* `SesionSeguraTest::test_csrf_no_se_omite_por_sec_fetch_site_same_origin_en_laravel_13` verifica que una mutación con `Sec-Fetch-Site: same-origin` es rechazada (`TokenMismatchException` → 419) sin token y con token inválido, y aceptada con el token válido de la sesión.
   - La configuración `config/sanctum.php` (`validate_csrf_token`) sigue apuntando a `App\Http\Middleware\VerifyCsrfToken`.

### 3. Evidencia de verificación al cierre de F06 (`D01-CA07`, `D06-CA03`, `D06-CA04`, `D09-CA04`, `D09-CA05`)

- `php artisan --version`: `Laravel Framework 13.46.0`
- `composer validate --strict`: válido · `composer audit --locked`: `No security vulnerability advisories found.` · `composer check-platform-reqs`: todos en `success` (`php 8.5.13`).
- `php vendor/bin/phpunit --display-warnings --display-deprecations --display-phpunit-deprecations` (PHPUnit `12.5.48`, sobre `saunavida_ci` aislada): **199 pruebas, 1126 aserciones, 0 errores, 0 fallos, 0 warnings, 0 deprecaciones, 11 omitidas** (`25.96 s`, `28 MB`).
- Controles S01–S05 (`probar-archivos-publicos.mjs`, `probar-almacenamiento.mjs`, `validate-session-storage.mjs`, `generar-permisos.php --check` con 95 códigos) y `npm run lint --prefix frontend`: en verde (`0`).
- **Pendiente de F09:** Playwright HTTPS (`e2e/05-sesiones.spec.ts`) con el servidor real de Laravel 13 para confirmar CSRF real en navegador.

### 4. Verificación en la base local existente

- En Windows, la terminal seguía resolviendo `php` a PHP 8.3.30. Se seleccionó para la sesión de PowerShell el PHP 8.5.12 ya instalado en Laragon, con su `php.ini`. `php artisan --version` devolvió Laravel 13.46.0 y Composer validó el manifiesto y los requisitos del lock.
- En el entorno aislado de ejecución, PHP abría `vendor/autoload.php` pero `is_readable()` devolvía `false`. PHPUnit arrancó normalmente al ejecutar el mismo PHP fuera de ese entorno.
- Se comprobó que la conexión efectiva era MySQL local con la base `saunavida` y tablas InnoDB. La preparación de los usuarios QA en `SaunaVidaTestCase` quedó dentro de la transacción que se revierte en cada prueba.
- Con `SAUNAVIDA_PRUEBAS_LOCALES_AUTORIZADAS=true`, `php vendor/bin/phpunit --testsuite Feature` dio **198 pruebas aprobadas, 1094 aserciones, 0 fallos, 0 errores, 0 omitidas** con PHP 8.5.12 y PHPUnit 12.5.48. El resultado corresponde a la base local existente.
