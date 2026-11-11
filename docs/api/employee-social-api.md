# Perfiles y amistades de empleados

La sección **Equipo y amigos** aparece en `/empleados` en modo conectado para administración, sala y cocina. Permite consultar el propio perfil y el de compañeros, enviar/aceptar/rechazar/cancelar solicitudes, listar amigos y eliminar una amistad. Desde cualquier perfil ajeno se abre el chat existente; desde el chat se vuelve al perfil del destinatario. Ser amigo no es requisito para conversar ni concede permisos laborales.

## Alcance y datos

- Requiere sesión de personal activo y restaurante activo, con la misma política del panel y chat actuales. Clientes y roles desconocidos no tienen acceso.
- Solo muestra compañeros activos del mismo restaurante y con un rol reconocido de personal. Una baja o cambio de restaurante impide nuevas interacciones y oculta el perfil de las listas.
- Los perfiles sociales exponen exclusivamente `userId`, `employeeId`, `name`, `position` y `role`. No exponen correo, teléfono, credenciales o datos laborales privados, tampoco para administradores. La gestión administrativa existente conserva sus propios permisos.
- Las amistades usan IDs de **usuario**, no IDs de empleado. El origen de la solicitud se obtiene de la sesión.
- Se reutiliza `Friendship` y sus estados existentes. No cambia el esquema, no hay migraciones nuevas y no se ejecuta ningún cambio de datos sobre las bases de desarrollo.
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

El directorio incluye `relationship`: `self`, `none`, `incoming`, `outgoing` o `friends`. Las listas de amigos solo incluyen compañeros actualmente accesibles. No hay notificaciones ni actualización automática: el botón **Actualizar** recupera solicitudes nuevas; las acciones propias actualizan la lista al terminar.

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
