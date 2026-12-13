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
