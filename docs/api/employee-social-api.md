# Perfiles y amistades de empleados

La sección **Equipo y amigos** aparece en `/empleados` en modo conectado para administración, sala y cocina. Permite consultar el propio perfil y el de compañeros, enviar/aceptar/rechazar/cancelar solicitudes, listar amigos y eliminar una amistad. Desde cualquier perfil ajeno se abre el chat existente; desde el chat se vuelve al perfil del destinatario. Ser amigo no es requisito para conversar ni concede permisos laborales.

## Alcance y datos

- Requiere sesión de personal activo y restaurante activo, con la misma política del panel y chat actuales. Clientes y roles desconocidos no tienen acceso.
- Solo muestra compañeros activos del mismo restaurante y con un rol reconocido de personal. Una baja o cambio de restaurante impide nuevas interacciones y oculta el perfil de las listas.
- Los perfiles sociales exponen exclusivamente `userId`, `employeeId`, `name`, `position` y `role`. No exponen correo, teléfono, credenciales o datos laborales privados, tampoco para administradores. La gestión administrativa existente conserva sus propios permisos.
- Las amistades usan IDs de **usuario**, no IDs de empleado. El origen de la solicitud se obtiene de la sesión.
- Se reutiliza `Friendship` y sus estados existentes. No cambia el esquema, no hay migraciones nuevas y las pruebas utilizan una base desechable independiente.
- Se guardan los dos usuarios, el estado de la solicitud y su fecha. Una amistad no hace pública la lista de amigos de otra persona. Eliminar/cancelar elimina esa relación; rechazar conserva el estado hasta una nueva solicitud.

## Rutas

Todas tienen prefijo `/api/employee-social`, requieren cookie y devuelven `Cache-Control: no-store`. Las mutaciones comprueban el origen del navegador. No requieren cuerpo.

| Método | Ruta                      | Resultado                                                    |
| ------ | ------------------------- | ------------------------------------------------------------ |
| GET    | `/directory`              | Perfiles del equipo y relación con el usuario actual         |
| GET    | `/profiles/:userId`       | Perfil básico de un compañero o propio                       |
| GET    | `/friends`                | Listas `friends`, `incoming` y `outgoing` del usuario actual |
| POST   | `/friends/:userId`        | Crea una solicitud pendiente; 201                            |
| PATCH  | `/friends/:userId/accept` | Acepta una solicitud recibida; 200                           |
| PATCH  | `/friends/:userId/reject` | Rechaza una solicitud recibida; 200                          |
| DELETE | `/friends/:userId`        | Elimina la amistad o cancela la solicitud entre ambos; 204   |

El directorio incluye `relationship`: `self`, `none`, `incoming`, `outgoing` o `friends`. Las listas de amigos solo incluyen compañeros actualmente accesibles. El directorio se actualiza cada 15 segundos mientras está visible y también desde **Actualizar**. Las solicitudes nuevas generan avisos en Notificaciones.

Se rechaza añadirse a uno mismo (400), IDs inválidos (400), compañeros inaccesibles (404), duplicados en cualquier dirección (409) y responder a una solicitud que no se ha recibido (403). Las operaciones se ejecutan en una transacción con bloqueo PostgreSQL por pareja de usuarios, ordenada por ID, para evitar duplicados A→B/B→A concurrentes. Después de un rechazo se puede volver a solicitar amistad.

## Validación

Requisitos: Node >=22.12, dependencias instaladas, Docker y la imagen `postgres:17-alpine`, OpenSSL, puertos 3003 y 18447 libres.

Desde la raíz de esta copia de trabajo:

```bash
npm run test:ci --workspace @picasso/backend
npm run test:ci --workspace @picasso/frontend
npm run build --workspace @picasso/frontend
bash scripts/validate-employee-social.sh
```

El último comando crea un contenedor PostgreSQL desechable, sin volumen compartido y con un puerto de base de datos asignado automáticamente. Compila el servidor, aplica las migraciones existentes únicamente a esa base nueva y ejecuta las pruebas de permisos, perfiles, ciclo de amistad, concurrencia, persistencia tras reiniciar y chat HTTPS/WebSocket. Detiene y elimina su contenedor al terminar. No usa el archivo `.env` ni las bases y contenedores habituales.

Para una revisión manual, entrar con dos cuentas de empleados activos del mismo restaurante: consultar perfiles, enviar y aceptar una solicitud, comprobar la lista en ambas cuentas, abrir el chat desde el perfil, intercambiar mensajes y eliminar la amistad. Repetir el envío con rechazo o cancelación. Verificar que una cuenta cliente y un empleado de otro restaurante no pueden acceder a esos perfiles ni amistades.

## Validación de la integración actual — 14 de noviembre de 2026

Rama `codex/user-interaction`, basada en la autenticación y el administrador inicial actuales. Se incorpora el trabajo de perfiles y amistades del commit `9674325`; se conserva el registro y Google OAuth de la rama de autenticación.

- 462 pruebas de backend y 167 de frontend superadas.
- Prueba real aislada con PostgreSQL, HTTPS y WebSocket superada: ciclo de amistad, solicitudes inversas simultáneas, aislamiento por cuenta/restaurante, datos privados, persistencia tras reiniciar y envío/recepción del chat.
- Las solicitudes nuevas aparecen al refrescar la lista. El sistema guarda un aviso para el destinatario.

El alcance del módulo son los usuarios empleados del restaurante. Los clientes públicos no acceden al directorio ni al chat interno. La edición del perfil, los avatares y el estado de conexión pertenecen al módulo de gestión de usuarios y no se presentan como completados aquí.

Comprobación visual en la web local: la sesión real del administrador muestra **Equipo y amigos**, el perfil propio y las pestañas de amigos y solicitudes. La instancia actual solo contiene ese empleado; el recorrido entre varias cuentas se ha comprobado en la base aislada.

## Alta por correo desde administración

En **Empleados → Dar acceso a un empleado**, buscar el correo exacto de una cuenta que haya iniciado sesión con Google. Solo se admiten cuentas activas verificadas con rol público y sin empleado. Completar nombre, apellidos, puesto y acceso Sala/Cocina. El restaurante se toma de la sesión del administrador y el alta del empleado y el rol es atómica. La persona debe recargar la web después. No se crean cuentas ni contraseñas y no se permite otorgar administración por este formulario; se asigna después en Cuentas y permisos.

`POST /api/employee-social/accounts/find` recibe `{email}` y devuelve solo el correo de una cuenta elegible. `POST /api/employee-social/accounts/enroll` recibe `{email,firstName,lastName,positionId,role}`, donde role es `staff` o `kitchen`. Ambas rutas son exclusivas de administración; requieren cookie y origen válido. Se vuelve a comprobar la cuenta al guardar y se bloquean altas concurrentes de un mismo usuario. Una cuenta no elegible devuelve 404; los datos inválidos, 400.

## Perfil privado propio

`GET /api/employee-social/me` devuelve los datos de la ficha del personal autenticado: nombre, apellidos, teléfono, fechas, correo, puesto, rol, restaurante e idioma. Solo el propio usuario obtiene su contacto y fechas a través de esta ruta. `PATCH` admite exclusivamente `{firstName,lastName,phone}`; el teléfono puede vaciarse con `""`. El servidor obtiene el usuario y empleado de la sesión; rechaza IDs, roles, puestos o campos ajenos al perfil. Exige personal, cuenta y restaurante activos. La interfaz de Mi perfil refresca la sesión tras guardar.

La gestión administrativa se ha reunido en Empleados: seleccionar una persona abre datos laborales, estado y permisos. Se conserva la separación de acciones de baja del empleado y bloqueo de cuenta. No hay migraciones nuevas ni funciones de subida de imágenes en este cambio.

Validación del cambio de ficha única y perfil: 463 pruebas de backend y 175 de frontend superadas, además de PostgreSQL/HTTPS/WebSocket con datos desechables. El navegador de la instancia habitual estaba sin sesión al terminar; la interacción del formulario está cubierta por las pruebas de interfaz.

## Presencia y avatar

La sesión del personal envía `POST /api/employee-social/me/presence` cada 25 segundos mientras la aplicación está visible. Solo se marca la sesión autenticada. La presencia caduca tras 75 segundos sin actividad y se revoca al cerrar esa sesión. Varias sesiones cuentan de forma independiente. El directorio y las listas incluyen `online` solo para amistades aceptadas del mismo restaurante. No exponen marcas de tiempo ni otra información de sesión.

El directorio y el perfil propio usan un avatar de iniciales generado localmente. El propio perfil se edita en `/cuenta`, también accesible desde **Equipo y amigos**.
