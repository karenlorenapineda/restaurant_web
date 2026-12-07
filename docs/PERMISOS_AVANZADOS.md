# Gestión de cuentas y permisos

Administración gestiona las cuentas de empleados de su restaurante desde **Empleados**. Para incorporar a alguien, busca el correo de su cuenta registrada en **Dar acceso a un empleado** y asigna Sala o Cocina. Se admiten cuentas con contraseña o con Google. Si el correo figura como no verificado, confirma con la persona que esa es su cuenta antes de darle acceso. El correo de acceso no se reasigna desde la ficha.

## Operaciones

- **Cambiar rol**: Administración, Sala o Cocina para cuentas y empleados activos. Revoca las sesiones de la cuenta afectada.
- **Transferir mi administración**: promueve a otro empleado activo del mismo restaurante y cambia al emisor a Sala, atómicamente. Revoca las sesiones de ambos.
- **Bloquear cuenta**: impide todo acceso autenticado y revoca sesiones, conservando datos. Desbloquear requiere iniciar sesión de nuevo.
- **Desactivar empleado**: impide usar el panel interno, pero permite mantener acceso como cuenta pública.
- **Dar de baja la cuenta**: eliminación lógica reversible; bloquea la cuenta, desactiva al empleado y conserva historial e identidad.
- **Restaurar cuenta**: retira la baja y asigna Sala. Reactivar al empleado y conceder administración son operaciones separadas.

El último administrador activo no puede degradarse, bloquearse, darse de baja ni cambiar de puesto. La transferencia permite relevarlo al asegurar primero un sustituto. Las mutaciones se serializan por restaurante y vuelven a verificar al administrador dentro de la transacción. Las restricciones se aplican en el servidor.

## API

Prefijo `/api/managed-users`; exige administración, limita los destinos al propio restaurante y devuelve `Cache-Control: no-store`. Las mutaciones validan origen y cuerpo. Un destino de otro restaurante devuelve 404; dejar el restaurante sin administrador devuelve 409.

| Método | Ruta                           | Acción                                        |
| ------ | ------------------------------ | --------------------------------------------- |
| GET    | `/` y `/:id`                   | Listado y ficha                               |
| PATCH  | `/:id`                         | Nombre, apellidos y datos laborales admitidos |
| PATCH  | `/:id/role`                    | `{role: admin\|staff\|kitchen}`               |
| POST   | `/transfer`                    | `{targetUserId}`                              |
| POST   | `/:id/block` y `/:id/activate` | Bloqueo y desbloqueo                          |
| DELETE | `/:id`                         | Baja lógica                                   |
| POST   | `/:id/restore`                 | Restauración con rol mínimo                   |

La migración `20261116160000_add_user_soft_delete` añade `users.deleted_at`. Las cuentas dadas de baja reservan correo e identidad; no se ofrece borrado físico ni anonimización. Validación con PostgreSQL, HTTPS y WebSocket: `bash scripts/validate-employee-social.sh`.
