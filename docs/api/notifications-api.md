# Notificaciones

**Notificaciones** está en el menú lateral del panel de **Empleados**. La ruta directa es `/empleados/notificaciones`. La bandeja es persistente, pagina 25 avisos y permite marcar uno o todos como leídos. Los textos se traducen en ES/EN/PT. La fecha, el estado de lectura y el tipo de evento son los únicos datos de cada aviso que devuelve la API.

| Método y ruta                       | Resultado                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /api/notifications?before=…`   | Avisos propios recientes, contador sin leer y cursor de la página siguiente                 |
| `PATCH /api/notifications/:id/read` | Marca un aviso propio como leído y devuelve el contador sin leer. Un ID ajeno devuelve 404. |
| `PATCH /api/notifications/read-all` | Marca todos los avisos propios como leídos y devuelve el contador actualizado               |

Los cambios guardados de empleados, cuentas, perfiles, carta, inventario, insumos, recetas, pedidos y amistades generan avisos para quien hace la operación. Las altas de cuenta, las solicitudes y respuestas de amistad, cambios de acceso y mensajes de chat también generan avisos para la cuenta correspondiente. No se guarda texto privado de mensajes ni se notifican intentos fallidos.

Los avisos al destinatario de chat, amistad, cuenta y pedidos de clientes (online o de mesa compartida) se guardan en la misma transacción que el cambio. El borrado de recetas genera un aviso al administrador que lo ejecuta cuando se elimina al menos una receta. Los avisos que confirman una acción administrativa se registran después de guardarla. Si falla solo el registro de esa confirmación, el servidor conserva la respuesta de éxito de la operación y registra el fallo para evitar reintentos de una escritura ya aplicada.

La prueba aislada `bash scripts/validate-employee-social.sh` cubre persistencia, aislamiento entre cuentas, paginación, lectura individual y masiva, y eventos de flujos reales.
