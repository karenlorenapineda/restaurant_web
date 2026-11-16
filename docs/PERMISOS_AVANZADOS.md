# Gestión de cuentas y permisos

## Recorrido desde el panel

Solo administración ve **Empleados**. Al seleccionar una persona se abre una ficha única con datos laborales, estado y permisos. El listado incluye las cuentas vinculadas a empleados de su restaurante, también bloqueados o dados de baja. Permite buscar por nombre/correo, consultar la ficha y editar nombre y apellidos. El correo de Google es la identidad de acceso: no se reasigna desde este formulario. El resto de los datos laborales y puestos se gestionan en Empleados.

Para incorporar una cuenta nueva, la persona entra primero con Google y el administrador la busca por correo en **Empleados → Dar acceso a un empleado**. El alta crea la ficha y asigna Sala/Cocina en una transacción, sin introducir IDs ni contraseñas. Una cuenta pública sin empleado no puede entrar al panel interno ni consultar usuarios.

## Roles y transferencia

- Administración: gestión de empleados/cuentas, catálogo y operaciones permitidas al administrador.
- Sala: operaciones y pedidos de sala; sin gestión de usuarios ni permisos.
- Cocina: consulta interna, chat y estados permitidos de pedidos; sin creación de pedidos de sala ni gestión de usuarios.

El selector cambia los permisos de una cuenta existente; permite nombrar administradores. Solo se asignan roles a cuentas y empleados activos. Todos los cambios de seguridad muestran primero una revisión con la cuenta y el efecto, antes de confirmar.

**Transferir mi administración** promueve al destinatario y cambia al administrador que realiza la operación a Sala, en una única transacción. No cambia los puestos laborales ni traslada personas entre restaurantes. El destinatario debe ser otro empleado activo del mismo restaurante. El último administrador activo no puede degradarse, bloquearse, darse de baja ni cambiar su puesto. La transferencia sí permite relevarlo porque primero asegura un administrador sustituto dentro de la misma operación.

Cambiar un rol revoca todas las sesiones de la cuenta afectada. La transferencia revoca las de ambas cuentas: deben volver a iniciar sesión. El servidor comprueba los permisos actuales en cada petición y cada entrega de chat, independientemente de lo que muestre una pestaña antigua.

## Bloqueo, baja y restauración

- **Bloquear cuenta** impide todo acceso autenticado, incluida Mi cuenta, y revoca las sesiones. Conserva su ficha laboral y datos. Desbloquear no revive las sesiones antiguas: debe iniciar sesión de nuevo.
- Desactivar solo al empleado desde Empleados bloquea el panel interno, pero permite conservar una sesión de cuenta pública. Es una acción distinta del bloqueo de cuenta.
- **Dar de baja la cuenta** es una eliminación lógica reversible: marca la cuenta con `deleted_at`, la bloquea, desactiva al empleado y revoca sus sesiones. Conserva IDs, pedidos, amistades y mensajes para no romper el historial. No constituye un borrado físico ni anonimización de datos personales.
- **Restaurar cuenta** elimina la marca de baja y asigna Sala, sin recuperar privilegios de administración anteriores. El empleado queda de baja hasta pulsar **Reactivar empleado** o activarlo desde Empleados. Recuperar el rol de administrador requiere después otro cambio explícito.

Una cuenta dada de baja no puede desbloquearse directamente ni editarse sin restauración. Las identidades y correos se conservan reservados, impidiendo reutilizar una identidad de Google para recuperar acceso tras la baja. Una solicitud de eliminación definitiva de datos requiere revisión del equipo y del historial asociado; este panel no ofrece borrado físico.

## API

Todas las rutas `/api/managed-users` requieren una sesión de administración y devuelven `Cache-Control: no-store`. Todas las mutaciones validan el origen. La búsqueda de cuentas no vinculadas sigue siendo por correo exacto en el alta existente; no se ofrece un directorio global de clientes públicos.

| Método | Ruta                          | Acción                                              |
| ------ | ----------------------------- | --------------------------------------------------- |
| GET    | `/managed-users`              | Listado del restaurante                             |
| GET    | `/managed-users/:id`          | Ficha de cuenta                                     |
| PATCH  | `/managed-users/:id`          | `{firstName,lastName}`                              |
| PATCH  | `/managed-users/:id/role`     | `{role: admin\|staff\|kitchen}`                     |
| POST   | `/managed-users/transfer`     | `{targetUserId}`; el emisor se obtiene de la sesión |
| POST   | `/managed-users/:id/block`    | Bloqueo de cuenta                                   |
| POST   | `/managed-users/:id/activate` | Desbloqueo de cuenta                                |
| DELETE | `/managed-users/:id`          | Baja lógica                                         |
| POST   | `/managed-users/:id/restore`  | Restauración con rol mínimo                         |

Las mutaciones serializan por restaurante con el mismo bloqueo PostgreSQL de las bajas/cambios de puesto. Tras obtener el bloqueo vuelven a comprobar que quien opera siga siendo administrador activo. El destino se busca siempre dentro de su restaurante; un ID de otro restaurante devuelve 404. No se admiten correos, contraseñas, restaurantes ni roles arbitrarios en los cuerpos de edición. Las peticiones que dejarían al restaurante sin administrador devuelven 409.

## Migración y validación

`20261116160000_add_user_soft_delete` añade únicamente `users.deleted_at`, nullable. No modifica las cuentas existentes. Aplicar con el flujo habitual de migraciones antes de arrancar la nueva versión del backend.

La prueba `scripts/managed-users-checks.cjs` se ejecuta con `bash scripts/validate-employee-social.sh` en una base PostgreSQL temporal, nueva y local. Cubre todas las rutas desde cuentas anónimas/no administradoras, aislamiento entre restaurantes, edición, validación estricta, promoción/degradación, transferencia atómica, sesiones revocadas, bloqueo, baja/restauración, conservación del historial y bajas simultáneas entre gestión de cuentas y gestión de empleados. No cambia cuentas reales ni crea accesos persistentes en la instancia habitual.

Las pruebas de frontend verifican selección/búsqueda, revisión y cancelación antes de conceder permisos, rechazo de operaciones obsoletas, protección del último administrador, restauración separada de la reactivación, actualización de la sesión propia y ES/EN/PT.

Validación del 16 de noviembre de 2026: 463 pruebas de backend y 175 de frontend superadas; compilaciones de producción y prueba integrada con PostgreSQL/HTTPS/WebSocket superadas. La revisión de la instancia habitual confirmó la nueva sección y los controles deshabilitados del último administrador. Se guardó una copia privada de PostgreSQL antes de aplicar la migración aditiva. La ficha del único administrador, que estaba previamente de baja, se reactivó con autorización expresa del usuario.

La ficha única permite editar nombre, apellidos, teléfono y puesto en una sola operación. El puesto del último administrador sigue protegido. La desactivación del empleado y el bloqueo de la cuenta se ofrecen como acciones distintas con su explicación antes de confirmar. Ya no hay una sección de navegación separada para permisos.
