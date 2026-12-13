# S06 — F02: Inventario, auditoría y matriz de compatibilidad de dependencias (E02)

- **Rama de trabajo:** `migracion_laravel` (creada desde `version-mejorada-diciembre`, commit base `f7cfa712`).
- **Alcance autorizado:** exclusivamente local, sin `git push` ni intervención en hosting.
- **Fecha de verificación:** 13/12/2026.

---

## 1. Entorno local verificado (insumos para D01, D02 y D05)

| Componente | Versión / Estado verificado | Observación técnica |
|---|---|---|
| PHP activo (CLI / Composer) | `8.3.30` (`C:\laragon\bin\php\php-8.3.30-Win32-vs16-x64\php.exe`) | Cumple todas las extensiones de Laravel 10, 11 y 12 (`pdo_mysql`, `mbstring`, `openssl`, `curl`, `fileinfo`, `dom`, `xml`, `ctype`, `filter`, `hash`, `session`, `tokenizer`, `Zend OPcache`). |
| PHP 8.5 disponible en equipo | `8.5.13` (`C:\laragon\bin\php\php-8.5.13-nts-Win32-vs17-x64\php.exe`) | Instalado en Laragon; antes de activar F05 se deben habilitar en su `php.ini` las extensiones `pdo_mysql`, `mbstring`, `openssl`, `curl` y `fileinfo`. |
| Composer | `2.9.5` (`composer validate --strict` → válido) | `composer.json` y `composer.lock` sincronizados. |
| Motor SQL local | `10.11.18-MariaDB` (`NO_ZERO_IN_DATE,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION`) | Base aislada `saunavida_ci` creada desde `docs/_backup/esquema_real.sql` + migraciones + fixtures sintéticos; la base operativa `saunavida` no se usa en pruebas. |
| Suite base en `saunavida_ci` | PHPUnit `10.5.63`: **197 pruebas, 1122 aserciones, 0 fallos, 11 omitidas** (28.18 s) | Las 11 omitidas corresponden a escenarios que requieren turno cerrado inicial. |

---

## 2. Inventario de dependencias Composer (`backend/`)

### 2.1. Dependencias directas de producción (`require`)

| Paquete | Restricción actual | Versión en `composer.lock` | Última disponible | Uso real verificado en código | Decisión y transición por fase |
|---|---|---|---|---|---|
| `php` | `^8.1` | Runtime `8.3.30` | `8.5.13` local | Runtime general | **F03:** subir a `^8.2`. **F05:** subir y validar `^8.5` (o `^8.3` si se mantiene compatibilidad CI hasta alinear workflow). |
| `laravel/framework` | `^10.10` | `10.50.2` | `13.46.0` | Núcleo API REST, Eloquent, sesiones MySQL, Gates/Policies, CSRF | **F03:** `^11.0` · **F04:** `^12.0` · **F06:** `^13.0`. |
| `laravel/sanctum` | `^3.3` | `3.3.3` | `4.5.0` | Autenticación SPA con sesión/cookies (S03/S04) y `HasApiTokens` | **F03:** actualizar a `^4.0` (requerido por Laravel 11+; compatible con 11, 12 y 13). |
| `guzzlehttp/guzzle` | `^7.2` | `7.10.0` | `8.7.0` (`7.17+` en rama 7) | `0` imports directos `GuzzleHttp\*`, pero **usado** por `Illuminate\Support\Facades\Http` (`5` llamadas `Http::` para consulta DNI Factiliza y pruebas) | **Conservar** y subir restricción a `^7.8` (resuelve los 14 avisos en `7.10.0` al actualizar a `>=7.17.4`). |
| `laravel/tinker` | `^2.8` | `2.11.1` | `3.2.0` | `0` imports en `app/`; consola interactiva `php artisan tinker` | **F03–F04:** mantener `^2.9`. **F06 (Laravel 13):** actualizar a `^3.0` (`2.11.1` solo soporta hasta `illuminate/* ^12.0`). |

### 2.2. Dependencias directas de desarrollo (`require-dev`)

| Paquete | Restricción actual | Versión en `composer.lock` | Última disponible | Uso real verificado | Decisión y transición por fase |
|---|---|---|---|---|---|
| `fakerphp/faker` | `^1.9.1` | Instalado en lock | `1.24.x` | Factories / fixtures de prueba | **Conservar** (`^1.23`). |
| `laravel/pint` | `^1.0` | `1.20.0` | `1.32.3` | Estilo de código PHP (1 aviso `medium` en `1.20.0`) | **Conservar** y actualizar (`^1.24`+) desde F03; configurar regla y check en F11. |
| `laravel/sail` | `^1.18` | `1.53.0` | `1.72.0` | **`0` referencias** en código, scripts y CI; no existe `docker-compose.yml` en el repositorio | **Retirar en F03** con evidencia de falta de uso (`D03-CA05`). |
| `mockery/mockery` | `^1.4.4` | `1.6.12` | `1.6.15` | Dobles de prueba disponibles en `tests/` | **Conservar** (`^1.6`). *(Nota: `laravel/framework 11.0.0` inicial chocaba con `>=1.6.8`, resuelto en `11.x` actuales).* |
| `nunomaduro/collision` | `^7.0` | `7.12.0` | `8.9.6` | Reporte de errores CLI y PHPUnit (`7.x` declara conflicto con `laravel/framework >=11.0.0`) | **F03:** actualizar a `^8.1` (compatible con Laravel 11, 12 y 13). |
| `phpunit/phpunit` | `^10.1` | `10.5.63` | `12.5.48` | Suite `Feature` y `Unit` (`197` pruebas) | **F03:** `^10.5` o `^11.0`. **F04:** `^11.0`. **F06 (Laravel 13):** `^12.0` (adaptando atributos/configuración XML si aplica). |
| `spatie/laravel-ignition` | `^2.0` | `2.9.1` | `2.12.1` | **`0` referencias** en código; backend exclusivamente JSON API y Laravel 11+ incorpora página de error propia. `2.x` bloquea Laravel 13 (`illuminate/support ^10|^11|^12`) | **Retirar en F03** con evidencia (`D03-CA05`), eliminando además `spatie/flare-client-php` transitivo. |

### 2.3. Dependencias transitivas críticas para la migración

| Paquete transitivo | Versión actual | Impacto en migración (`composer why-not`) | Fase de cambio |
|---|---|---|---|
| `nesbot/carbon` | `2.73.0` | `8` referencias directas a `Carbon` + fechas Eloquent en zona `America/Lima`. Laravel 11 acepta `^2.72.6|^3.8.4`; **Laravel 12 y 13 exigen `^3.8.4`**. Atención a `diffIn*` con signo/decimales en Carbon 3. | **F04** (revisión exhaustiva de temporizadores de ducha, cierres y reportes en `America/Lima`). |
| `symfony/*` (`http-foundation`, `http-kernel`, `routing`, `console`, `mailer`, `mime`, `process`, `uid`, `yaml`, `error-handler`, `finder`, `var-dumper`) | `6.4.32–6.4.34` | Laravel 11 sube a `^7.0`, Laravel 12 a `^7.2`, Laravel 13 a `^7.4 || ^8.0`. Resuelve los 17 avisos de seguridad actuales de Symfony 6.4. | **F03 → F04 → F06** (resolución automática vía Composer). |
| `laravel/prompts` | `0.1.25` | Laravel 12 y 13 exigen `^0.3.0`. | **F04**. |
| `nunomaduro/termwind` | `1.17.0` | Laravel 11, 12 y 13 exigen `^2.0`. | **F03**. |
| `brick/math` | `0.12.3` | Laravel 13 exige `^0.14.2 || ^0.15 || ^0.16 || ^0.17`. | **F06**. |
| `laravel/serializable-closure` | `1.3.7` | Laravel 13 exige `^2.0.10`. | **F06**. |
| `league/commonmark` | `2.8.0` | `17` avisos de seguridad en `2.8.0`; Laravel 13 exige `^2.8.1`+. | **F03** (subirá al último parche `2.x` sin vulnerabilidades). |

---

## 3. Matriz de compatibilidad por fase (F03 a F06 y F11)

| Paquete | Base (L10) | F03 (Laravel 11 · PHP 8.3) | F04 (Laravel 12 · PHP 8.3) | F05 (PHP 8.5 local) | F06 (Laravel 13 · PHP 8.5) | F11 (Calidad) |
|---|---|---|---|---|---|---|
| `php` | `^8.1` (8.3.30) | `^8.2` (8.3.30) | `^8.2` (8.3.30) | `^8.5` (8.5.13) | `^8.5` (8.5.13) | `^8.5` |
| `laravel/framework` | `10.50.2` | `^11.0` | `^12.0` | `^12.0` | `^13.0` | `^13.0` |
| `laravel/sanctum` | `3.3.3` | `^4.0` | `^4.0` | `^4.0` | `^4.0` | `^4.0` |
| `nesbot/carbon` | `2.73.0` | `^2.72.6 \| ^3.8` | `^3.8.4` | `^3.8.4` | `^3.8.4` | `^3.8.4` |
| `guzzlehttp/guzzle` | `7.10.0` | `^7.8` (`>=7.17.4`) | `^7.8` | `^7.8` | `^7.8` | `^7.8` |
| `laravel/tinker` | `2.11.1` | `^2.9` | `^2.9` | `^2.9` | `^3.0` | `^3.0` |
| `nunomaduro/collision` | `7.12.0` | `^8.1` | `^8.1` | `^8.1` | `^8.1` | `^8.1` |
| `phpunit/phpunit` | `10.5.63` | `^10.5` | `^11.0` | `^11.0` | `^12.0` | `^12.0` |
| `laravel/pint` | `1.20.0` | `^1.24` | `^1.24` | `^1.24` | `^1.24` | `^1.24` (configurado) |
| `laravel/sail` | `1.53.0` | **Retirado** | — | — | — | — |
| `spatie/laravel-ignition` | `2.9.1` | **Retirado** | — | — | — | — |
| `larastan/larastan` | No instalado | — | — | — | — | `require-dev` (solo dev) |

> **Nota sobre migraciones de Sanctum 4 en F03:** Sanctum 4 carga migraciones desde la aplicación y no de forma implícita desde el vendor si se desactiva, y `authenticateSessions` / middleware SPA deben verificarse contra la implementación existente de S03/S04 (`IniciarSesionSpa`, `VerificarSesionActiva`, `VerifyCsrfToken`) para conservar intactas las sesiones de 12 h en MySQL y CSRF.

---

## 4. Resumen de auditoría de seguridad (`composer audit` y `npm audit`)

### 4.1. Backend (`composer audit --locked`)
- **Total actual:** **98 avisos** distribuidos en **14 paquetes** (`0` paquetes abandonados):
  - `laravel/framework` (`10.50.2`): 36 avisos (`1 critical`, `3 high`, `28 medium`, `4 low`) — motivados por fin de soporte de seguridad de Laravel 10 (S06.01).
  - `league/commonmark` (`2.8.0`): 17 avisos (`9 high`, `7 medium`, `1 low`).
  - `guzzlehttp/guzzle` (`7.10.0`) y `guzzlehttp/psr7`: 19 avisos combinados (`1 high`, `15 medium`, `3 low`).
  - `symfony/*` (`6.4.x`): 17 avisos combinados (`5 high`, `11 medium`, `6 low` entre subpaquetes).
  - `nesbot/carbon` (`2.73.0`): 2 avisos (`2 medium`).
  - `laravel/pint` (`1.20.0`): 1 aviso (`1 medium`).
  - `league/flysystem` (`3.32.0`): 1 aviso (`1 low`).
- **Mitigación prevista:** se resuelven de forma estructural entre **F03 y F06** al subir Laravel, Symfony, Guzzle, CommonMark, Carbon y Pint con `composer update` controlado y verificación de `composer audit --locked` en cada etapa.

### 4.2. Frontend (`npm audit` y `npm outdated`)
- **Política S06:** conservar React 18 + TypeScript 5 + Vite 5 + Tailwind 3 sin migraciones mayores ajenas a S06, ni ejecutar `npm audit fix --force`.
- **Total actual:** **31 avisos** (`1 critical`, `11 high`, `18 moderate`, `1 low`):
  - **Sin uso en código y sin parche upstream:** `xlsx` (`0.18.5`, severidad `high`, Prototype Pollution / ReDoS, **0 importaciones en `frontend/src`** — las exportaciones usan CSV/PDF propios en `exportarReportes.ts` y `jspdf`). Candidato justificado a retirar en F11 (`D03-CA05`).
  - **Actualizaciones compatibles de producción disponibles (sin ruptura mayor):** `jspdf` (`4.2.0 → 4.2.1`, corrige aviso `critical`), `axios` (`1.13.6 → 1.22.0`, corrige avisos `high`), `dompurify` (`3.3.1 → 3.5.1`, fijado exacto en `package.json`, corrige aviso `high`), `react-router-dom` (`6.30.3 → 6.30.6`, corrige aviso `moderate`), `postcss` (`8.5.8 → 8.5.35`, corrige avisos `high`). Se podrán aplicar de forma segura en F11 junto con la limpieza de `frontend/node_modules` del índice Git (`17,500` archivos rastreados).
  - **Herramientas solo de desarrollo con cambio semver mayor (`vite 8`, `eslint 10`, `@typescript-eslint 8`):** no expuestas en el bundle estático de producción (`frontend/dist`); documentadas para evaluación en el ciclo de mantenimiento preventivo (F12) sin forzar migración mayor en S06.

---

## 5. Registro de evidencias de F02

| Criterio | Fase | Entorno | Comando / Verificación | Resultado obtenido | Estado |
|---|---|---|---|---|---|
| `D01-CA01` | F02 | Local Windows / Git | `git rev-parse HEAD` al crear `migracion_laravel` | Base `f7cfa712` sobre `version-mejorada-diciembre`; Laravel `10.50.2`, Sanctum `3.3.3`, Carbon `2.73.0`, PHPUnit `10.5.63` | Aprobado con evidencia |
| `D02-CA01` / `CA02` / `CA03` | F02 | Local Laragon / XAMPP | `php -v`, `composer -V`, `php -m` | PHP CLI y Composer en `8.3.30`; PHP `8.5.13` localizado en Laragon para F05 | Aprobado con evidencia |
| `D02-CA07` | F02 | MySQL local | `SELECT VERSION(), @@sql_mode` | `10.11.18-MariaDB`, `NO_ZERO_IN_DATE,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION` | Aprobado con evidencia |
| `D03-CA01` / `CA02` / `CA04` | F02 | `backend/` | `composer validate --strict`, `composer outdated --direct`, `composer why-not laravel/framework 11.0.0 / 12.0.0 / 13.0.0` | `composer.json` válido; 12 dependencias directas clasificadas (prod/dev) y matriz F03–F06 definida | Aprobado con evidencia |
| `D03-CA03` | F02 | `backend/` y `frontend/` | `composer audit --locked`, `npm audit` | 98 avisos en 14 paquetes Composer (`0` abandonados) y 31 avisos npm clasificados por aplicabilidad | Aprobado con evidencia |
| `D03-CA05` | F02 | `backend/` y `frontend/` | Búsqueda estática de imports y archivos de configuración | Evidencia de `0` usos para `laravel/sail`, `spatie/laravel-ignition` y `xlsx` | Aprobado con evidencia |
| `D03-CA08` | F02 | `backend/` | `composer check-platform-reqs` | 20/20 requisitos en `success` sin `--ignore-platform-reqs` | Aprobado con evidencia |
| `D09-CA01` / `CA02` / `CA03` | F02 | `saunavida_ci` (aislada) | Migraciones + fixtures + `php vendor/bin/phpunit --testsuite Feature` | `197` pruebas, `1122` aserciones, `0` errores/fallos, `11` omitidas; base real `saunavida` intacta | Aprobado con evidencia |
