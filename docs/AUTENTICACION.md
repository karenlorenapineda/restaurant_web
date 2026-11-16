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

Google OAuth está conectado a las sesiones del proyecto. Las rutas y el botón se habilitan al configurar las tres variables del proveedor; sin credenciales Google aparece deshabilitado y el acceso con contraseña sigue disponible. Una cuenta OAuth sin contraseña no puede entrar con password. Ver [configuración y pruebas de Google OAuth](OAUTH_GOOGLE.md).

## Migración

`20261105120000_add_persistent_auth_sessions` añade tabla de sesiones, clave interna opcional de rol e índices en una transacción. No reescribe usuarios, contraseñas ni roles existentes. Si existen correos duplicados ignorando mayúsculas o identidades OAuth repetidas, se detiene en lugar de fusionar cuentas; revisar antes en una copia.

Las tres migraciones de autenticación, cuotas y OAuth se aplicaron a la base habitual el 14 de noviembre de 2026, con copia de seguridad y comprobación previa sobre una copia. No ejecutar `prisma migrate reset` sobre una base de proyecto.

## Verificación

Compilación completa, 446 pruebas de backend y 156 de frontend pasando.

`scripts/auth-integration-smoke.cjs` ejecuta PostgreSQL y HTTPS reales con certificado local validado. Parte de una base nueva y vacía llamada `picasso_auth_integration`, aplica primero las siete migraciones originales, crea una cuenta y rol de personal de prueba y aplica las migraciones de sesiones y límites de acceso. Verifica que se conservan email, hash y rol.

Comprueba registro/login/me, defaults sin privilegios, rechazo de datos inválidos y roles inyectados, conflicto concurrente de email, sales diferentes para contraseñas iguales, errores de login genéricos, cookies, origen externo, reinicio, logout, caducidad, usuario desactivado y borrado en cascada. Prueba el adaptador OAuth sin contactar con Google.

Para repetir: crear una base desechable nueva y vacía, compilar el backend y ejecutar el script con `DATABASE_URL` apuntando expresamente a esa base local. Requiere Node >=22.12, OpenSSL y puertos libres 3002 y 18445. Aplica las migraciones, crea sus datos y arranca y detiene backend y terminador TLS temporal. Se niega a utilizar otro nombre de base o una base con tablas públicas.

## Pendiente

1. Configurar una clave de chat propia (`CHAT_ENCRYPTION_KEY`) y su gestión antes de usar datos reales; el adaptador heredado conserva un valor de prueba por defecto.
   Google OAuth quedó activado y probado con una cuenta real el 14 de noviembre de 2026: retorno a `/cuenta`, cuenta verificada y sesión persistente, sin asignación automática de permisos de personal.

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

## Límites de acceso

`POST /api/auth/login`, `POST /api/auth/register` y `POST /api/auth/google/start` reservan cuota antes de validar el DTO o comprobar contraseñas. El origen del navegador se comprueba primero. Los límites son comunes a todas las instancias que usan la misma base; reiniciar el backend no los borra. Una migración aditiva, `20261107210000_add_auth_rate_limits`, crea únicamente `auth_rate_limits`, sin modificar cuentas ni sesiones existentes.

| Cuota                                                                            | Máximo por ventana de 15 minutos |
| -------------------------------------------------------------------------------- | -------------------------------- |
| Origen, login, registro e inicio OAuth combinados, incluso solicitudes inválidas | 60 solicitudes                   |
| Registro por origen, incluidos duplicados e inválidos                            | 10 solicitudes                   |
| Login por correo normalizado y origen                                            | 5 intentos fallidos o en curso   |
| Login por correo normalizado desde cualquier origen                              | 30 intentos fallidos o en curso  |

Un login correcto libera solo su propia reserva de las dos cuotas de correo. No elimina fallos concurrentes o anteriores ni reinicia la cuota de origen. Las reservas se realizan con escrituras atómicas en PostgreSQL; correo/origen y correo global se reservan en una transacción. Si se agota la cuota global, se revierte la reserva del par. Un resultado tardío no puede liberar una reserva de una ventana nueva.

El correo se normaliza igual que en los DTO; un correo no válido no crea filas arbitrarias por cuenta y sigue consumiendo cuota de origen. IPv4 y su representación IPv6 mapeada comparten origen. IPv6 se agrupa por prefijo /64. Los contadores guardan únicamente claves SHA-256, intentos y fin de ventana, sin contraseñas ni direcciones/correos en claro. Estas claves son datos seudonimizados, no datos anónimos. Al iniciar el servicio y cada 15 minutos se eliminan en lotes de hasta 1000 los contadores cuya ventana terminó hace más de 24 horas; las ventanas activas no se borran. La limpieza es gradual y no se ejecuta mientras el backend esté detenido.

Agotar cualquier cuota devuelve HTTP **429**, `Cache-Control: no-store` y `Retry-After` entre 1 y 900 segundos, con un mensaje genérico idéntico para correos existentes e inexistentes. Reintentar durante el bloqueo no prolonga la ventana. No se desactiva la cuenta ni se bloquean sesión actual o logout. Si el almacén de contadores falla, se devuelve **503** antes de autenticar; no se permite continuar sin el límite. Un error al liberar una reserva de login ya correcto no cambia el resultado: la reserva caduca con su ventana y se registra solo una advertencia genérica.

La interfaz muestra la espera en español, inglés y portugués, impide envíos repetidos y habilita el formulario al terminar el plazo. Conserva el correo y vacía las contraseñas; no reenvía credenciales automáticamente. Recargar o manipular la interfaz no elimina el límite del servidor.

### Origen y proxy

En desarrollo directo, `AUTH_TRUST_PROXY_HOPS` vale **0** por defecto: no se usan las cabeceras reenviadas para decidir la IP. `compose.yaml` configura **1** para su backend privado detrás de un único Nginx. Nginx sobrescribe `X-Forwarded-For` con la dirección que observa; un valor enviado por el cliente no se conserva. El backend no publica puerto en Compose. No exponer ese backend directamente ni añadir rutas de proxy más cortas con confianza de un salto: la configuración de confianza debe corresponder a la topología real, como explica [Express](https://expressjs.com/en/guide/behind-proxies/). Otros valores hacen fallar el arranque.

Se limita también por cuenta para cubrir intentos repartidos entre distintas direcciones, siguiendo el criterio descrito por [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#login-throttling). Los umbrales y ventanas de esta tabla son decisiones del proyecto.

### Prueba real de los límites

`scripts/auth-rate-limit-smoke.cjs` requiere Node >=22.12, OpenSSL, puertos 3004/18448 libres y una base local **nueva y vacía** llamada `picasso_auth_rate_limit_integration`. Compilar y ejecutar con `DATABASE_URL` apuntando únicamente a esa base desechable. El script se niega a usar otra o una que ya tenga tablas; aplica migraciones, arranca y detiene backend/TLS temporales y utiliza certificado validado. No hay variable de producción para desactivar las cuotas durante las pruebas.

Comprueba cinco fallos y bloqueo, `Retry-After`, persistencia tras reiniciar, recuperación al caducar ventanas, liberación de reservas correctas, cuentas inexistentes, concurrencia con dos clientes de base de datos, cuota global desde distintos orígenes, finalizaciones tardías, limpieza, registro, datos inválidos, logout durante bloqueo, fallo del almacén y cabeceras falsificadas. Solo sus fixtures aisladas adelantan ventanas o limpian contadores entre escenarios.

También se verificó la imagen de producción en el proyecto Docker independiente `picasso-auth-limits-ui-validation-20261107`, HTTPS 18449, con Nginx real y un gestor automático de cookies Secure: límites, normalización de correo, cabeceras falsas, `Retry-After`, sesión/logout durante el bloqueo y carga del frontend construido. No es una revisión visual en navegador. Las bases habituales no se han migrado ni modificado.

El inicio de OAuth tiene además un máximo de 10 intentos por origen en 15 minutos. Comparte la cuota general de 60 con login/registro y devuelve la misma espera 429. El retorno se vincula al navegador con una cookie temporal HttpOnly/Secure y una transacción de PostgreSQL de un solo uso, con caducidad de 10 minutos. El cliente OIDC comprueba también la firma del token con las claves de Google. El callback elimina el intento antes de canjear el código; repetirlo no crea una sesión nueva. El detalle de activación y las comprobaciones están en [Google OAuth](OAUTH_GOOGLE.md).

## Integración con los módulos de main

La analítica de actividad requiere administración y fuerza el restaurante de la sesión en todos los informes y exportaciones. El canal Socket.IO `/analytics` comprueba origen, cookie, rol y restaurante al conectar/suscribirse/refrescar y antes de cada entrega a un destinatario. Una sesión revocada no sigue recibiendo informes por permanecer en una sala.

El cifrado de chat exige `CHAT_ENCRYPTION_KEY` en el entorno: 64 caracteres hexadecimales (recomendado) o 32 bytes UTF-8 para compatibilidad. No hay clave de producción por defecto. Generarla una vez con `openssl rand -hex 32`, conservarla junto a las copias privadas y no cambiarla sin migrar los mensajes cifrados. Los valores fijos de los scripts de pruebas pertenecen únicamente a bases nuevas desechables.

Regresión completa aislada: `bash scripts/validate-auth-suite.sh` valida registro/login/sesiones, límites persistentes y OAuth con emisor de prueba firmado. `bash scripts/validate-employee-social.sh` valida perfiles, amigos, permisos, gestión de cuentas, informes y canales HTTPS/WebSocket. Ninguno usa la base habitual.

En una actualización con mensajes existentes, conserva exactamente la clave con la que se cifraron. El formato anterior de 32 bytes sigue siendo compatible si se proporciona explícitamente por entorno. Si la instancia usaba la antigua clave implícita del código, no generes otra y reinicies: primero prepara una copia y una migración de cifrado con el responsable de esa instancia. Quitar el valor por defecto no vuelve a cifrar las filas existentes. La instancia local revisada tenía cero mensajes; se comprobó de nuevo antes de desplegar.
