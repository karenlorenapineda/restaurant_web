# Autenticación: persistencia y rutas activas

Rama: `feature/authentication-integration`. Conserva la base del compañero de `origin/feat/authentication-backend` (`060c913`).

## Rutas

`AuthModule` registra controlador, servicios y adaptadores Prisma. El frontend ya utiliza estas rutas y el contexto de sesión. Los permisos de negocio son el siguiente paso.

| Ruta                      | Resultado                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register` | Crea usuario público y sesión. Devuelve solo `id` y `email`.                                              |
| `POST /api/auth/login`    | Verifica credenciales y crea un token de sesión nuevo.                                                    |
| `GET /api/auth/session`   | Devuelve ID, correo y contexto del propio empleado activo, si existe. No acepta seleccionar otro usuario. |
| `GET /api/auth/me`        | Consulta el usuario de la sesión válida; 401 si falta, caduca o el usuario está desactivado.              |
| `POST /api/auth/logout`   | Revoca el token y elimina la cookie. Devuelve 204, incluso si ya no existe.                               |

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

Compilación completa, 357 pruebas de backend y 116 de frontend pasando.

`scripts/auth-integration-smoke.cjs` ejecuta PostgreSQL y HTTPS reales con certificado local validado. Parte de una base nueva y vacía llamada `picasso_auth_integration`, aplica primero las siete migraciones antiguas, crea una cuenta y rol de personal de prueba y aplica la nueva. Verifica que se conservan email, hash y rol.

Comprueba registro/login/me, defaults sin privilegios, rechazo de datos inválidos y roles inyectados, conflicto concurrente de email, sales diferentes para contraseñas iguales, errores de login genéricos, cookies, origen externo, reinicio, logout, caducidad, usuario desactivado y borrado en cascada. Prueba el adaptador OAuth sin contactar con Google.

Para repetir: crear una base desechable nueva y vacía, compilar el backend y ejecutar el script con `DATABASE_URL` apuntando expresamente a esa base local. Requiere Node >=22.12, OpenSSL y puertos libres 3002 y 18445. Aplica las migraciones, crea sus datos y arranca y detiene backend y terminador TLS temporal. Se niega a utilizar otro nombre de base o una base con tablas públicas.

## Pendiente

1. Permisos por rol/restaurante en HTTP y WebSocket y sustitución de la identidad temporal en pedidos. Comprobar empleados activos y acceso a cada conversación.
2. Límites de intentos y medidas operativas antes de exponer el login al público.
3. Rutas y configuración de Google OAuth y almacenamiento temporal de state/nonce/PKCE.

## Frontend conectado

- `/entrar`, `/registro`, `/cuenta` (alias `/login`, `/register`, `/account`). Formularios y mensajes en español, inglés y portugués.
- La cabecera muestra acceso o cuenta según la sesión verificada. Registro y login envían solo email/contraseña y consultan `/auth/session` antes de mostrar éxito; si la cookie no se conserva, se informa sin simular una sesión.
- La sesión se restaura al cargar y se revisa al volver a la pestaña cuando hay un usuario conectado. Tokens y contraseñas no se guardan en localStorage ni se leen desde JavaScript de la cookie HttpOnly.
- Logout admite 204, retira los datos de cuenta y evita que una respuesta pendiente restaure una sesión cerrada. Si falla en el servidor, no se presenta como completado.
- `/empleados` en modo API exige una sesión y un contexto de empleado activo de un restaurante activo. Un cliente o rol desconocido no carga los catálogos del panel. El selector de roles queda solo en la demostración de datos locales.
- La vista se deriva en servidor de roles explícitos de la base: administrador, cocina y sala; el ID numérico del rol no decide acceso. Roles no reconocidos (incluido Gerente hasta definir su política) no habilitan el panel.
- El emisor del chat del frontend es el usuario autenticado. El servidor aún debe comprobar identidad y permisos en sus endpoints y sockets en el siguiente paso.
- El panel sigue desactivado en el build de producción, salvo la opción existente para entornos aislados `VITE_ENABLE_DEV_PANEL=true`, mientras se conectan las comprobaciones de permisos del servidor. No exponerlo al público todavía.

Vite y Nginx conservan el Host original, incluido su puerto, para que las peticiones del frontend pasen la comprobación de origen del backend. Las rutas de autenticación usan Cache-Control no-store y sus peticiones evitan caché.

La prueba HTTPS real con Nginx y un gestor automático de cookies se ha ejecutado en el proyecto Docker aislado `picasso-auth-ui-validation-20261105`, en el puerto 18446. Verificó registro/login/session/logout, contexto del propio empleado, rechazo de selección de otro usuario y carga del frontend construido. No constituye una revisión visual en navegador. Las bases y servicios habituales se mantuvieron intactos.
