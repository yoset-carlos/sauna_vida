# S06 — E03: Informe de compatibilidad PHP 8.5 y requisitos de hosting

- **Rama de trabajo:** `migracion_laravel` (solo local, sin `push` ni intervención en hosting).
- **Fase:** F05 — Transición independiente de PHP `8.3.30` → PHP `8.5.13` sobre Laravel `12.77.0`.

---

## 1. Runtime PHP 8.5 local verificado (`D02-CA01`, `CA02`, `CA04`, `CA05`, `CA06`)

| Elemento | Estado verificado |
|---|---|
| Binario PHP 8.5 | `PHP 8.5.13 (cli) (built: Nov 18 2026 00:59:53) (NTS Visual C++ 2022 x64)` con `Zend Engine v4.5.13` y `Zend OPcache v8.5.13` (`C:\laragon\bin\php\php-8.5.13-nts-Win32-vs17-x64\php.exe`). |
| Perfil `php.ini` de trabajo | `.runtime/php85/php.ini` (cargado mediante `PHPRC`, `date.timezone = America/Lima`, `memory_limit = 512M`, `opcache.enable = 1`, `opcache.enable_cli = 1`, certificados TLS verificados). |
| Extensiones activas comprobadas | `bcmath`, `ctype`, `curl`, `dom`, `exif`, `fileinfo`, `filter`, `gd`, `hash`, `iconv`, `intl`, `json`, `libxml`, `mbstring`, `mysqli`, `mysqlnd`, `openssl`, `pcre`, `PDO`, `pdo_mysql`, `pdo_sqlite`, `Phar`, `random`, `session`, `SimpleXML`, `sodium`, `sqlite3`, `tokenizer`, `uri`, `xml`, `xmlreader`, `xmlwriter`, `xsl`, `Zend OPcache`, `zip`, `zlib`. |
| `composer check-platform-reqs` | **19/19 requisitos en `success`** con `php 8.5.13` y restricción `"php": "^8.5"` en `backend/composer.json`. |
| Alineación con CI (`D02-CA09`) | `.github/workflows/seguridad-sesiones.yml` actualizado de `php-version: '8.3'` a `php-version: '8.5'`. |

> **Nota para activar PHP 8.5 globalmente en la terminal de Laragon/Windows:** si deseas que `php` apunte por defecto a `8.5.13` fuera de `PHPRC`, copia `.runtime/php85/php.ini` a `C:\laragon\bin\php\php-8.5.13-nts-Win32-vs17-x64\php.ini` y selecciona `php-8.5.13` en el menú de Laragon (*PHP → Version*).

---

## 2. Incompatibilidad detectada en PHP 8.5 y solución aplicada

1. **Deprecación de `PDO::MYSQL_ATTR_SSL_CA` en PHP 8.5 (`backend/config/database.php:63`):**
   - *Síntoma:* PHP 8.5 deprecó las constantes específicas de driver en la clase `PDO` en favor de la subclase `Pdo\Mysql`. Al arrancar Laravel se emitía `Deprecated: Constant PDO::MYSQL_ATTR_SSL_CA is deprecated since 8.5, use Pdo\Mysql::ATTR_SSL_CA instead`, lo que además contaminaba `STDOUT` en los subprocesos de `ConcurrenciaSesionTest`.
   - *Solución:* se actualizó `backend/config/database.php` a `(PHP_VERSION_ID >= 80500 ? \Pdo\Mysql::ATTR_SSL_CA : \PDO::MYSQL_ATTR_SSL_CA) => env('MYSQL_ATTR_SSL_CA')`, manteniendo compatibilidad hacia atrás y dejando **0 deprecaciones** en PHP 8.5.
2. **Actualizaciones transitivas habilitadas por PHP `^8.5`:**
   - Composer actualizó automáticamente `symfony/clock` (`v8.2.0`), `symfony/css-selector` (`v8.2.1`), `symfony/event-dispatcher` (`v8.2.1`), `symfony/string` (`v8.2.1`) y `symfony/translation` (`v8.1.14`), con `0` avisos en `composer audit --locked`.

---

## 3. Comparativo funcional y de recursos (PHP 8.3.30 vs PHP 8.5.13 sobre Laravel 12.77.0)

| Métrica (suite completa `198` pruebas sobre `saunavida_ci`) | F04 (PHP 8.3.30) | F05 (PHP 8.5.13 + OPcache CLI) | Variación |
|---|---|---|---|
| Pruebas / Aserciones | `198` / `1123` | `198` / `1123` | Idéntica cobertura |
| Errores / Fallos / Deprecaciones | `0` / `0` / `0` | `0` / `0` / `0` | Sin regresiones |
| Tiempo total de suite | `23.87 s` | **`19.54 s`** | **−18.1 %** (−30.7 % respecto a los `28.18 s` de L10) |
| Memoria pico reportada por PHPUnit | `56.00 MB` | **`24.00 MB`** | **−57.1 %** |

---

## 4. Lista de verificación previa obligatoria para el hosting cPanel (NO ejecutar aún — `D02-CA08`, `D02-CA10`)

El hosting cuenta con acceso SSH, pero **no debe tocarse hasta concluir S06 y contar con autorización de despliegue**. Antes de desplegar en el futuro:
1. Comprobar por SSH tanto el binario **PHP CLI** (`php -v`, `php -m`) como el **PHP FPM/CGI web** asignado al dominio en MultiPHP Manager de cPanel: ambos deben ser **`8.5.x`** (`D02-CA01`, `D02-CA09`).
2. Confirmar presencia de las extensiones `pdo_mysql`, `mbstring`, `openssl`, `curl`, `fileinfo`, `ctype`, `filter`, `hash`, `session`, `tokenizer`, `dom`, `xml`, `json` y `Zend OPcache` (`D02-CA05`, `D02-CA08`).
3. Confirmar versión efectiva de MariaDB/MySQL en el servidor (el volcado reciente de producción evidencia `10.11.15-MariaDB-cll-lve`, equivalente al `10.11.18-MariaDB` validado en local — `D02-CA07`).
4. **Regla de bloqueo (`D02-CA10`):** si el selector de PHP de cPanel aún no ofrece `PHP 8.5.x` con todas las extensiones anteriores tanto en web como en CLI, **bloquear el despliegue** hasta habilitarlo o aprobar explícitamente la alternativa prevista en RT02.
