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

Ejecutar `bash scripts/validate-employee-social.sh` con Node >=22.12, Docker y OpenSSL. Crea una base temporal y comprueba permisos, privacidad, amistades concurrentes, persistencia y chat HTTPS/WebSocket.

## Alta por correo desde administración

En **Empleados → Dar acceso a un empleado**, buscar el correo exacto de una cuenta registrada con contraseña o con Google. La cuenta debe estar activa, tener rol público y no estar vinculada a un empleado. Si el correo aparece como no verificado, administración debe confirmar la identidad de la cuenta antes de otorgar acceso. Completar nombre, apellidos, puesto y acceso Sala/Cocina. El restaurante se toma de la sesión del administrador y el alta del empleado y el rol es atómica. La persona debe recargar la web después. No se crean cuentas ni contraseñas y no se permite otorgar administración por este formulario; se asigna después en Cuentas y permisos.

`POST /api/employee-social/accounts/find` recibe `{email}` y devuelve el correo y su estado de verificación (`emailVerified`) de una cuenta elegible. `POST /api/employee-social/accounts/enroll` recibe `{email,firstName,lastName,positionId,role}`, donde role es `staff` o `kitchen`. Ambas rutas son exclusivas de administración; requieren cookie y origen válido. Se vuelve a comprobar la cuenta al guardar y se bloquean altas concurrentes de un mismo usuario. Una cuenta no elegible devuelve 404; los datos inválidos, 400.

## Perfil privado propio

`GET /api/employee-social/me` devuelve los datos de la ficha del personal autenticado: nombre, apellidos, teléfono, fechas, correo, puesto, rol, restaurante e idioma. Solo el propio usuario obtiene su contacto y fechas a través de esta ruta. `PATCH` admite exclusivamente `{firstName,lastName,phone}`; el teléfono puede vaciarse con `""`. El servidor obtiene el usuario y empleado de la sesión; rechaza IDs, roles, puestos o campos ajenos al perfil. Exige personal, cuenta y restaurante activos. La interfaz de Mi perfil refresca la sesión tras guardar.

La gestión administrativa se ha reunido en Empleados: seleccionar una persona abre datos laborales, estado y permisos. Se conserva la separación de acciones de baja del empleado y bloqueo de cuenta. No hay migraciones nuevas ni funciones de subida de imágenes en este cambio.

## Presencia y avatar

La sesión del personal envía `POST /api/employee-social/me/presence` cada 25 segundos mientras la aplicación está visible. Solo se marca la sesión autenticada. La presencia caduca tras 75 segundos sin actividad y se revoca al cerrar esa sesión. Varias sesiones cuentan de forma independiente. El directorio y las listas incluyen `online` solo para amistades aceptadas del mismo restaurante. No exponen marcas de tiempo ni otra información de sesión.

El directorio y el perfil propio usan un avatar de iniciales generado localmente. El propio perfil se edita en `/cuenta`, también accesible desde **Equipo y amigos**.

## Foto de perfil

`POST /api/employee-social/me/avatar` recibe un archivo en el campo multipart `file`. Se aceptan PNG, JPEG, GIF y WebP de hasta 10 MB. `DELETE /api/employee-social/me/avatar` vuelve al avatar de iniciales. Ambas operaciones devuelven `{ avatarUrl }`. El perfil propio y el directorio incluyen también ese campo.

Solo el titular puede actualizar la foto. Solo el personal activo del mismo restaurante puede verla. Las imágenes se guardan en el volumen de archivos, dentro de `uploads/avatars`. Al cambiar o quitar la foto, se retira la anterior y se registra un aviso de cambio de perfil.
