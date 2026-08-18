# Flujo 01 — Autenticación, roles y sesión

## Qué ve el usuario

1. Abre la aplicación y aterriza en `/login`.
2. Escribe **usuario** y **contraseña** (usuario, no correo).
3. Entra al `/dashboard`. Si es Administrador ve la pestaña **Usuarios**; si es
   Recepcionista, no.
4. La sesión no caduca. Sale con el botón de cerrar sesión.

## Recorrido técnico

```
LoginPage.tsx
   └── POST /login  { username, password }
          AuthController::login
             ├── User::where('username', …)->first()      ← SoftDeletes excluye los de baja
             ├── Hash::check(password, user->password)
             └── $user->createToken('auth_token')          → personal_access_tokens
   └── AuthContext guarda:
          localStorage['token']                            el bearer
          localStorage['saunavida_cached_user']            copia del usuario
   └── navigate('/dashboard')
```

Cada petición posterior pasa por el interceptor de `src/api/axios.ts`, que añade
`Authorization: Bearer <token>` y `Accept: application/json`.

## Tablas que se tocan

| Tabla | Operación |
|---|---|
| `users` | Lectura por `username` |
| `personal_access_tokens` | Inserción del token nuevo |

## El caché del usuario

`AuthContext` replica el usuario en `localStorage['saunavida_cached_user']`. Es
deliberado y la distinción importa:

- **Fallo de red** (la API no responde): la sesión sigue utilizable con los datos
  cacheados. El local tiene internet inestable y recepción tiene que poder seguir
  trabajando.
- **401 explícito** (el servidor dice que el token no vale): el interceptor **borra el
  token y redirige por completo a `/login`**.

## Roles

Solo existen dos, como cadenas simples en `users.rol`:

| Rol | Qué habilita |
|---|---|
| `Administrador` | Todo, incluidas las pestañas Usuarios, Compras y Ganancias |
| `Recepcionista` | Todo excepto lo anterior… **en la interfaz** |

`VerificarRol` acepta además **`Admin`** como alias de `Administrador`, porque las bases
armadas a mano usan ese valor.

### Dónde se comprueba el rol de verdad

**Solo cinco rutas** están protegidas en el servidor, con el middleware `rol:Administrador`:

```
GET|POST|DELETE  /compras  y  /compras/{id}
GET|POST         /proveedores
GET|POST         /inventario/costos-pendientes
GET              /reportes/ganancias
```

`UserController` añade su propia comprobación (`soloAdministrador()`) en `store`,
`update`, `destroy` y `restaurar` — **pero no en `index`**.

**Todo lo demás está abierto a cualquier usuario autenticado**, incluidos:

- borrar clientes, visitas y movimientos de caja
- cerrar caja
- editar el inventario y los precios
- crear y eliminar llaves

Es una decisión de diseño consciente del proyecto, pero conviene tenerla presente:
ocultar la pestaña en React no impide llamar al endpoint con `curl`.

## Verificación ejecutada

```
recep → GET /reportes/ganancias : 403   ✅
recep → GET /compras            : 403   ✅
admin → GET /reportes/ganancias : 200   ✅
recep → GET /users              : 200   ❌  debería ser 403
```

## Qué puede fallar

| Síntoma | Causa | Defecto |
|---|---|---|
| Recepción ve la lista de usuarios | `index()` sin `soloAdministrador()` | [A-01](../errores/registro-de-errores.md#a-01) |
| Un usuario con rol `Admin` no puede gestionar usuarios | `soloAdministrador` compara con `!==` estricto; `VerificarRol` sí acepta el alias | [A-01](../errores/registro-de-errores.md#a-01) |
| Fuerza bruta contra el login | Sin `throttle` en la ruta | [A-10](../errores/registro-de-errores.md#a-10) |
| Un token robado sirve para siempre | Sanctum sin expiración (128 tokens con `expires_at` NULL) | [A-10](../errores/registro-de-errores.md#a-10) |
| Un cliente sin `Accept: application/json` recibe 500 con traza | `Authenticate::redirectTo` hace `route('login')`, que no existe | [A-12](../errores/registro-de-errores.md#a-12) |
| No se puede crear el primer usuario en una instalación limpia | `AdminUserSeeder` inserta la columna `email`, que ya no existe | [A-16](../errores/registro-de-errores.md#a-16) |

## Cómo crear un usuario cuando no hay ninguno

`POST /users` exige estar autenticado como Administrador, así que en una base vacía hay
que romper el círculo desde consola:

```bash
cd backend
php artisan tinker --execute="
App\Models\User::updateOrCreate(
  ['username' => 'admin'],
  ['name' => 'Administrador', 'password' => 'ClaveSegura123', 'rol' => 'Administrador']
);"
```

El modelo castea `password => 'hashed'`, así que no hay que llamar a `Hash::make()`.
