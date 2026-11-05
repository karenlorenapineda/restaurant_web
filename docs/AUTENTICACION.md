# Autenticación: persistencia y rutas activas

Rama: `feature/authentication-integration`. Conserva la base del compañero de `origin/feat/authentication-backend` (`060c913`).

## Rutas

`AuthModule` registra controlador, servicios y adaptadores Prisma. Los permisos de negocio y el flujo del frontend son el siguiente paso.

| Ruta                      | Resultado                                                                                    |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `POST /api/auth/register` | Crea usuario público y sesión. Devuelve solo `id` y `email`.                                 |
| `POST /api/auth/login`    | Verifica credenciales y crea un token de sesión nuevo.                                       |
| `GET /api/auth/me`        | Consulta el usuario de la sesión válida; 401 si falta, caduca o el usuario está desactivado. |
| `POST /api/auth/logout`   | Revoca el token y elimina la cookie. Devuelve 204, incluso si ya no existe.                  |

Registro: email normalizado y contraseña de 12 a 128 caracteres. El formulario público no acepta rol, idioma ni restaurante. La migración crea el rol identificado por `systemKey=public_customer` y un idioma español si no existe. Registrar no asigna empleados ni restaurantes. Los IDs numéricos de los roles no indican permisos: nunca asumir que el ID 1 sea administrador.

Las interfaces originales conservan IDs de texto y los adaptadores validan su conversión a enteros positivos de PostgreSQL. Las respuestas públicas no incluyen hashes, tokens, roles internos ni otros usuarios.

## Sesiones y protección

- scrypt con sal aleatoria para contraseñas. Token opaco aleatorio con solo su hash SHA-256 almacenado en `auth_sessions`.
- Cookie `picasso_session`: HttpOnly, Secure, SameSite=Lax, Path=/ y sin Domain. Siete días de duración. Requiere HTTPS en navegador: Vite por HTTP no permite probar esta cookie segura.
- Persistencia tras reiniciar el backend. Logout revoca la sesión. La lectura elimina sesiones caducadas o detectadas de usuarios desactivados. El borrado de usuario elimina sus sesiones por clave foránea.
- Registro, login y logout rechazan orígenes de navegador de otro host/puerto, orígenes malformados y `Sec-Fetch-Site: cross-site`. Clientes sin Origin siguen admitidos.
- Índice SQL único sobre `LOWER(email)` y unicidad de proveedor/identidad OAuth. Conflictos concurrentes devuelven 409.

El cliente Google y el adaptador de su identidad se conservan. No se activan todavía rutas de inicio/callback OAuth ni credenciales del proveedor. Una cuenta OAuth sin contraseña no puede entrar con password.

## Migración

`20261105120000_add_persistent_auth_sessions` añade tabla de sesiones, clave interna opcional de rol e índices en una transacción. No reescribe usuarios, contraseñas ni roles existentes. Si existen correos duplicados ignorando mayúsculas o identidades OAuth repetidas, se detiene en lugar de fusionar cuentas; revisar antes en una copia.

No se aplicó a las bases habituales. No ejecutar `prisma migrate reset` sobre una base de proyecto.

## Verificación

Compilación completa, 344 pruebas de backend y 95 de frontend pasando.

`scripts/auth-integration-smoke.cjs` ejecuta PostgreSQL y HTTPS reales con certificado local validado. Parte de una base nueva y vacía llamada `picasso_auth_integration`, aplica primero las siete migraciones antiguas, crea una cuenta y rol de personal de prueba y aplica la nueva. Verifica que se conservan email, hash y rol.

Comprueba registro/login/me, defaults sin privilegios, rechazo de datos inválidos y roles inyectados, conflicto concurrente de email, sales diferentes para contraseñas iguales, errores de login genéricos, cookies, origen externo, reinicio, logout, caducidad, usuario desactivado y borrado en cascada. Prueba el adaptador OAuth sin contactar con Google.

Para repetir: crear una base desechable nueva y vacía, compilar el backend y ejecutar el script con `DATABASE_URL` apuntando expresamente a esa base local. Requiere Node >=22.12, OpenSSL y puertos libres 3002 y 18445. Aplica las migraciones, crea sus datos y arranca y detiene backend y terminador TLS temporal. Se niega a utilizar otro nombre de base o una base con tablas públicas.

## Pendiente

1. Pantallas de acceso y sesión del frontend; sustituir el selector de roles.
2. Permisos por rol/restaurante en HTTP y WebSocket y sustitución de la identidad temporal en pedidos. Comprobar empleados activos y acceso a cada conversación.
3. Límites de intentos y medidas operativas antes de exponer el login al público.
4. Rutas y configuración de Google OAuth y almacenamiento temporal de state/nonce/PKCE.
