# Autenticación: persistencia y rutas activas

Rama: `feature/authentication-integration`. Conserva la base del compañero de `origin/feat/authentication-backend` (`060c913`).

## Rutas

`AuthModule` registra controlador, servicios y adaptadores Prisma. El frontend ya utiliza estas rutas y el contexto de sesión. Los permisos de negocio comprueban sesión, rol y contexto activo en cada petición.

| Ruta                      | Resultado                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/register` | Crea usuario público y sesión. Devuelve solo `id` y `email`.                                              |
| `POST /api/auth/login`    | Verifica credenciales y crea un token de sesión nuevo.                                                    |
| `GET /api/auth/session`   | Devuelve ID, correo y contexto del propio empleado activo, si existe. No acepta seleccionar otro usuario. |
| `GET /api/auth/me`        | Consulta el usuario de la sesión válida; 401 si falta, caduca o el usuario está desactivado.              |
| `POST /api/auth/logout`   | Revoca el token y elimina la cookie. Devuelve 204, incluso si ya no existe.                               |

Registro: email normalizado y contraseña de 12 a 128 caracteres. El formulario público no acepta rol, idioma ni restaurante. La migración crea el rol identificado por `systemKey=public_customer` y un idioma español si no existe. Registrar no asigna empleados ni restaurantes. Los IDs numéricos de los roles no indican permisos: nunca asumir que el ID 1 sea administrador.

Las interfaces originales conservan IDs de texto y los adaptadores validan su conversión a enteros positivos de PostgreSQL. Registro y login no incluyen hashes, tokens, roles internos ni otros usuarios. El contexto de sesión devuelve únicamente el rol y empleado del propio usuario.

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

Compilación completa, 392 pruebas de backend y 117 de frontend pasando.

`scripts/auth-integration-smoke.cjs` ejecuta PostgreSQL y HTTPS reales con certificado local validado. Parte de una base nueva y vacía llamada `picasso_auth_integration`, aplica primero las siete migraciones antiguas, crea una cuenta y rol de personal de prueba y aplica la nueva. Verifica que se conservan email, hash y rol.

Comprueba registro/login/me, defaults sin privilegios, rechazo de datos inválidos y roles inyectados, conflicto concurrente de email, sales diferentes para contraseñas iguales, errores de login genéricos, cookies, origen externo, reinicio, logout, caducidad, usuario desactivado y borrado en cascada. Prueba el adaptador OAuth sin contactar con Google.

Para repetir: crear una base desechable nueva y vacía, compilar el backend y ejecutar el script con `DATABASE_URL` apuntando expresamente a esa base local. Requiere Node >=22.12, OpenSSL y puertos libres 3002 y 18445. Aplica las migraciones, crea sus datos y arranca y detiene backend y terminador TLS temporal. Se niega a utilizar otro nombre de base o una base con tablas públicas.

## Pendiente

1. Límites de intentos y medidas operativas antes de exponer el login al público. Configurar una clave de chat propia (`CHAT_ENCRYPTION_KEY`) y su gestión antes de usar datos reales; el adaptador heredado conserva un valor de prueba por defecto.
2. Rutas y configuración de Google OAuth y almacenamiento temporal de state/nonce/PKCE.

## Frontend conectado

- `/entrar`, `/registro`, `/cuenta` (alias `/login`, `/register`, `/account`). Formularios y mensajes en español, inglés y portugués.
- La cabecera muestra acceso o cuenta según la sesión verificada. Registro y login envían solo email/contraseña y consultan `/auth/session` antes de mostrar éxito; si la cookie no se conserva, se informa sin simular una sesión.
- La sesión se restaura al cargar y se revisa al volver a la pestaña cuando hay un usuario conectado. Tokens y contraseñas no se guardan en localStorage ni se leen desde JavaScript de la cookie HttpOnly.
- Logout admite 204, retira los datos de cuenta y evita que una respuesta pendiente restaure una sesión cerrada. Si falla en el servidor, no se presenta como completado.
- `/empleados` en modo API exige una sesión y un contexto de empleado activo de un restaurante activo. Un cliente o rol desconocido no carga los catálogos del panel. El selector de roles queda solo en la demostración de datos locales.
- La vista se deriva en servidor de roles explícitos de la base: administrador, cocina y sala; el ID numérico del rol no decide acceso. Roles no reconocidos (incluido Gerente hasta definir su política) no habilitan el panel.
- El emisor del chat se deriva de la sesión en el servidor. HTTP y WebSocket rechazan suplantación y acceso a conversaciones de terceros o de otro restaurante.
- El panel API funciona también en el build de producción, tras verificar la sesión y el empleado activo. El permiso se vuelve a comprobar en el servidor; ninguna variable del frontend permite saltárselo. La demostración local conserva su configuración separada.

Vite y Nginx conservan el Host original, incluido su puerto, para que las peticiones del frontend pasen la comprobación de origen del backend. Las rutas de autenticación usan Cache-Control no-store y sus peticiones evitan caché.

La prueba HTTPS real con Nginx y un gestor automático de cookies se ha ejecutado en el proyecto Docker aislado `picasso-auth-ui-validation-20261105`, en el puerto 18446. Verificó registro/login/session/logout, contexto del propio empleado, rechazo de selección de otro usuario y carga del frontend construido. No constituye una revisión visual en navegador. Las bases y servicios habituales se mantuvieron intactos.

## Permisos HTTP y WebSocket

`AccessPolicyGuard` es global: solo son públicas las rutas declaradas de salud, carta/destacados, categorías y autenticación. `me` y `session` mantienen además su comprobación de sesión. Una ruta nueva sin política explícita queda cerrada. Las respuestas internas usan `Cache-Control: no-store`; las mutaciones comprueban también el origen del navegador.

| Acción                                                                 | Administración | Sala                    | Cocina                  | Cuenta pública / rol desconocido |
| ---------------------------------------------------------------------- | -------------- | ----------------------- | ----------------------- | -------------------------------- |
| Carta pública                                                          | Sí             | Sí                      | Sí                      | Sí                               |
| Consultar panel, recetas, existencias, unidades y mesas                | Sí             | Sí                      | Sí                      | No                               |
| Editar carta, recetas, insumos e inventario                            | Sí             | No                      | No                      | No                               |
| Directorio de compañeros activos del propio restaurante                | Sí             | Sí, sin correo/teléfono | Sí, sin correo/teléfono | No                               |
| Gestionar empleados del propio restaurante                             | Sí             | No                      | No                      | No                               |
| Crear pedidos con empleado/restaurante de la sesión                    | Sí             | Sí                      | No                      | No                               |
| Consultar y cambiar estados válidos de pedidos propios del restaurante | Sí             | Sí                      | Sí                      | No                               |
| Chat con personal activo del propio restaurante                        | Sí             | Sí                      | Sí                      | No                               |
| Informes y exportaciones del propio restaurante                        | Sí             | No                      | No                      | No                               |

Los pedidos y empleados filtran el restaurante en las consultas y escrituras, también por ID; un ID externo devuelve 404 y no modifica existencias ni historial. No se acepta elegir restaurante o empleado al crear pedidos. Crear un empleado requiere una cuenta activa sin empleado asignado y el restaurante de la sesión; no cambia el rol del usuario. Los informes usan el filtro de restaurante ya existente, forzado desde la sesión; solicitar otro restaurante devuelve 403. No se han modificado los cálculos de analytics.

**Límite del modelo actual:** carta, recetas, insumos, inventario, unidades, puestos y mesas son catálogos compartidos, sin columna de restaurante. Sus lecturas requieren personal activo y sus escrituras administración cuando existen. No se presentan como inventarios independientes por sede: esa separación requeriría una migración de modelo y datos propia.

El WebSocket exige cookie válida y origen permitido al conectar, permite unirse solo al canal del propio usuario y valida cada mensaje con el mismo DTO estricto de HTTP. Un `senderId` en el mensaje se rechaza. Antes de entregar un mensaje se vuelve a comprobar la sesión, rol y restaurante de cada destinatario conectado: pertenecer a una sala no conserva acceso tras logout, caducidad o baja. También se comprueba que el usuario participe en el historial solicitado. Los roles desconocidos no habilitan chat.

`scripts/permissions-integration-smoke.cjs` prueba esta política con PostgreSQL, HTTPS y WebSocket sobre TLS con certificado validado. Requiere una base **nueva, local y vacía** llamada `picasso_permissions_integration`, Node >=22.12, OpenSSL y puertos 3003/18447 libres. Se ejecuta tras compilar con `DATABASE_URL` apuntando solo a esa base desechable; se niega a usar otra o una que tenga tablas. Incluye dos restaurantes, roles con IDs distintos de sus permisos, solicitudes manipuladas, logout con socket abierto, caducidad, cambios de rol y bajas. No utiliza las bases habituales.
