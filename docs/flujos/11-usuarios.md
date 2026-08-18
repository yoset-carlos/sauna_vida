# Flujo 11 — Gestión de usuarios

## Qué ve el usuario

La pestaña **Usuarios** (`UsuariosModulo.tsx`) solo aparece si
`user.rol === 'Administrador'`. Desde ahí se pueden crear cuentas, editar nombre, usuario
y rol, cambiar contraseñas, dar de baja y reactivar.

## Los dos roles

Cadenas simples en `users.rol` (varchar, sin enum):

| Rol | Qué habilita en la interfaz |
|---|---|
| `Administrador` | Todo, incluidas Usuarios, Compras y Ganancias |
| `Recepcionista` | Todo lo demás |

`VerificarRol` acepta además **`Admin`** como alias, porque las bases armadas a mano usan
ese valor.

---

## Endpoints

| | Método | Ruta | Comprobación |
|---|---|---|---|
| 👤 | `GET` | `/users` | ❌ **ninguna** |
| 🔒 | `POST` | `/users` | `soloAdministrador()` |
| 🔒 | `PUT` | `/users/{id}` | `soloAdministrador()` |
| 🔒 | `DELETE` | `/users/{id}` | `soloAdministrador()` |
| 🔒 | `POST` | `/users/{id}/restaurar` | `soloAdministrador()` |

> ❌ **`index()` no llama a `soloAdministrador()`.** Verificado en ejecución: una
> recepcionista hace `GET /users` y recibe **200** con la nómina completa —nombres,
> usuarios, roles y quién está de baja—. Las contraseñas sí quedan ocultas
> (`User::$hidden`), pero saber quién es administrador es la mitad del trabajo para un
> intento de acceso dirigido. Ver [A-01](../errores/registro-de-errores.md#a-01).

### La inconsistencia del alias `Admin`

```php
// VerificarRol — acepta el alias
if ($rol === 'admin') { $rol = 'administrador'; }

// UserController::soloAdministrador — comparación estricta
if ($request->user()?->rol !== 'Administrador') { abort(403); }
```

Un usuario con `rol = 'Admin'`:

- **entra** a `/compras`, `/proveedores` y `/reportes/ganancias` (middleware)
- **queda fuera** de la gestión de usuarios (controlador)
- **no cuenta** como administrador en la protección del «último admin»
  (`contarAdministradores()` compara `rol = 'Administrador'`)

Lo tercero es lo peligroso: con un solo `Administrador` y varios `Admin`, el sistema
permite dar de baja al único que el middleware reconoce… o al revés, bloquea una baja
legítima. **Necesita unificarse.**

---

## Crear un usuario — `POST /users`

```json
{ "name": "María López", "username": "maria",
  "password": "ClaveSegura1", "password_confirmation": "ClaveSegura1",
  "rol": "Recepcionista" }
```

| Campo | Regla |
|---|---|
| `name` | requerido, string, máx 255 |
| `username` | requerido, **único** en `users` |
| `password` | requerido, `confirmed`, `Rules\Password::defaults()` (mínimo 8) |
| `rol` | requerido, `in:Administrador,Recepcionista` |

**La contraseña no se hashea en el controlador**: el modelo la castea con
`'password' => 'hashed'`.

### Mensajes en español

Laravel no trae traducciones al español en este proyecto y los errores salían en inglés
al cajero («The username has already been taken»). `UserController::MENSAJES` los traduce
a mano:

```php
'username.unique'    => 'Ese nombre de usuario ya está en uso, elige otro.',
'password.confirmed' => 'Las dos contraseñas no coinciden.',
'password.min'       => 'La contraseña debe tener al menos 8 caracteres.',
'rol.in'             => 'El rol debe ser Administrador o Recepcionista.',
```

---

## Editar — `PUT /users/{id}`

Todos los campos usan `sometimes`, así que se puede enviar solo lo que cambia.
El `unique` del username ignora al propio usuario para poder guardar sin cambiarlo.

La contraseña solo se valida y actualiza si viene en la petición
(`if ($request->has('password'))`), de modo que editar el nombre no obliga a reescribirla.

### Protección del último administrador

```php
$sePierdeElUltimoAdmin = $request->filled('rol')
    && $request->rol !== 'Administrador'
    && $user->rol === 'Administrador'
    && $this->contarAdministradores($user->id) === 0;

if ($sePierdeElUltimoAdmin) { return 422 'No puedes quitar el rol de Administrador: es el único que queda.'; }
```

Quitarse a uno mismo el rol dejaría el sistema sin quien lo gestione, y no hay forma de
recuperarlo desde la interfaz.

---

## Dar de baja — `DELETE /users/{id}`

**No borra la fila.** `User` usa `SoftDeletes` porque `cajas.user_id`,
`ventas.usuario_id` e `historial_precios.user_id` apuntan aquí con claves foráneas
**RESTRICT**: un borrado real rompería esos registros. Así el nombre del cajero sigue
apareciendo en los cierres antiguos y la baja es reversible.

```php
$user->delete();          // marca deleted_at
$user->tokens()->delete(); // sin tokens no puede seguir usando la sesión abierta
```

Tres protecciones:

| Situación | Respuesta |
|---|---|
| Darse de baja a uno mismo | 422 «No puedes darte de baja a ti mismo.» |
| Dar de baja al único Administrador | 422 |
| Quitarse el rol de Administrador siendo el último | 422 (en `update`) |

Un usuario dado de baja **no puede iniciar sesión**: `AuthController::login` hace
`User::where('username', …)->first()` y el scope global de SoftDeletes excluye los
borrados.

---

## Reactivar — `POST /users/{id}/restaurar`

`User::withTrashed()->findOrFail($id)->restore()`.
Devuelve 422 si el usuario ya estaba activo.

`index()` usa `withTrashed()` precisamente para que la interfaz pueda listar a los de
baja y ofrecer reactivarlos.

---

## El arranque en frío

`POST /users` exige estar autenticado como Administrador, es decir, exige que **ya exista
un usuario**. En una base limpia no hay forma de crear el primero desde la aplicación.

`AdminUserSeeder` debería resolverlo, pero **está roto**: sigue insertando la columna
`email`, que se eliminó al cambiar el login a `username`
([A-16](../errores/registro-de-errores.md#a-16)).

Salida desde consola:

```bash
cd backend
php artisan tinker --execute="
App\Models\User::updateOrCreate(
  ['username' => 'admin'],
  ['name' => 'Administrador', 'password' => 'CAMBIAR_ESTA_CLAVE', 'rol' => 'Administrador']
);"
```

Corrección del seeder:

```php
User::updateOrCreate(
    ['username' => 'admin'],
    ['name' => 'Administrador', 'password' => 'CAMBIAR_ESTA_CLAVE', 'rol' => 'Administrador']
);
```

---

## Seguridad de la sesión

| Aspecto | Estado |
|---|---|
| Contraseñas | ✅ hasheadas por cast, ocultas en las respuestas |
| Tokens | ⚠️ **sin expiración** — 128 filas con `expires_at` NULL |
| Login | ❌ **sin límite de intentos** ([A-10](../errores/registro-de-errores.md#a-10)) |
| Baja de usuario | ✅ borra los tokens, corta la sesión |
| CSRF | No aplica: API pura con bearer token, `EnsureFrontendRequestsAreStateful` comentado |
| Listado de usuarios | ❌ abierto a Recepcionista ([A-01](../errores/registro-de-errores.md#a-01)) |

## Tablas que se tocan

| Tabla | Operación |
|---|---|
| `users` | Inserción, actualización, `deleted_at`, `restore` |
| `personal_access_tokens` | Borrado al dar de baja |

## Consultas de diagnóstico

```sql
-- Usuarios y su estado
SELECT id, username, name, rol, deleted_at FROM users ORDER BY name;

-- ¿Hay usuarios con el rol alias 'Admin'? (fuente de la inconsistencia)
SELECT id, username, rol FROM users WHERE rol NOT IN ('Administrador','Recepcionista');

-- Administradores activos
SELECT COUNT(*) FROM users WHERE rol = 'Administrador' AND deleted_at IS NULL;

-- Tokens vivos por usuario
SELECT u.username, COUNT(t.id) AS tokens, MAX(t.last_used_at) AS ultimo_uso
FROM users u LEFT JOIN personal_access_tokens t
       ON t.tokenable_id = u.id AND t.tokenable_type = 'App\\Models\\User'
GROUP BY u.id, u.username ORDER BY tokens DESC;
```
