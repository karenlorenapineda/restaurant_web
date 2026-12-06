# Autenticación

Registro y acceso con contraseña o [Google](OAUTH_GOOGLE.md). El frontend usa `/entrar`, `/registro` y `/cuenta` en ES/EN/PT. La sesión se confirma en el servidor; el panel exige personal y restaurante activos.

## Rutas

| Ruta                      | Resultado                                        |
| ------------------------- | ------------------------------------------------ |
| `POST /api/auth/register` | Cuenta pública y sesión; devuelve `id` y `email` |
| `POST /api/auth/login`    | Verifica credenciales y crea una sesión nueva    |
| `GET /api/auth/session`   | Identidad y contexto del propio empleado         |
| `GET /api/auth/me`        | Usuario actual; 401 si la sesión no es válida    |
| `POST /api/auth/logout`   | Revoca la sesión y elimina la cookie; 204        |

El correo se normaliza y la contraseña de registro tiene entre 12 y 128 caracteres. El registro no acepta rol ni restaurante. En una base sin cuentas, la primera cuenta creada recibe administración y una ficha de empleado automáticamente; las posteriores reciben el rol público. La comprobación y el alta se ejecutan en una transacción con bloqueo para evitar dos administradores iniciales simultáneos. Las contraseñas usan scrypt y sal aleatoria; PostgreSQL guarda únicamente el hash SHA-256 del token de sesión. La cookie `picasso_session` dura siete días y usa HttpOnly, Secure, SameSite=Lax y Path=/, sin Domain: el navegador necesita HTTPS. No se guardan credenciales en localStorage.

Registro, login y logout validan el origen. Las sesiones persisten tras reiniciar y se revocan al cerrar sesión o bloquear la cuenta. Las migraciones son aditivas; los duplicados de correo o identidad OAuth deben resolverse antes de aplicarlas, sin fusionar cuentas automáticamente.

## Permisos HTTP y WebSocket

`AccessPolicyGuard` cierra las rutas sin política explícita. Salud, carta pública y autenticación declaran sus excepciones. El servidor obtiene rol, empleado y restaurante de la sesión, valida el origen de las mutaciones y evita caché de respuestas internas.

Administración gestiona cuentas y catálogo; Sala crea pedidos; Cocina consulta y cambia los estados permitidos. El chat requiere personal activo del mismo restaurante. Los informes y el canal `/analytics` requieren administración y limitan los datos al restaurante de la sesión, comprobando también la revocación antes de entregar eventos.

Ver [gestión de permisos](PERMISOS_AVANZADOS.md), [administrador inicial](ADMIN_INICIAL.md) y [perfiles y amistades](api/employee-social-api.md).

## Límites de acceso

Los contadores persisten en PostgreSQL y se reservan antes de validar credenciales. Ventanas de 15 minutos:

| Cuota                                                        | Máximo |
| ------------------------------------------------------------ | -----: |
| Origen: login, registro e inicio OAuth combinados            |     60 |
| Registro por origen                                          |     10 |
| Login por correo y origen, fallidos o en curso               |      5 |
| Login por correo desde cualquier origen, fallidos o en curso |     30 |
| Inicio OAuth por origen                                      |     10 |

Un login correcto libera solo su reserva de correo. Agotar cuota devuelve 429 y `Retry-After`, sin prolongar el bloqueo ni impedir consultar la sesión o cerrar sesión. Un fallo del almacén devuelve 503. La interfaz muestra la espera y no reenvía contraseñas automáticamente. Los contadores guardan claves seudonimizadas SHA-256; los caducados se limpian gradualmente.

`AUTH_TRUST_PROXY_HOPS=0` en desarrollo directo y `1` detrás del único Nginx privado de Compose. Nginx sobrescribe `X-Forwarded-For`; no debe exponerse directamente el backend con confianza de un salto.

## Configuración y comprobación

`CHAT_ENCRYPTION_KEY` es obligatorio: generar una vez con `openssl rand -hex 32` y conservar la clave con las copias privadas. En instalaciones existentes, mantener exactamente la clave usada para cifrar mensajes; cambiarla requiere migrar el historial. Se admite el formato anterior de 32 bytes UTF-8 si se configura explícitamente.

```sh
npm run build
npm run test:ci
bash scripts/validate-auth-suite.sh
bash scripts/validate-employee-social.sh
```

Las dos suites de integración requieren Docker, Node >=22.12 y OpenSSL. Crean bases PostgreSQL temporales aisladas; no deben apuntarse a la base habitual. Cubren persistencia, cuotas, OAuth firmado, permisos, concurrencia y revocación en HTTP/WebSocket.
