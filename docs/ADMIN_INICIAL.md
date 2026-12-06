# Administrador inicial

1. Arrancar con `docker compose up -d --build` y entrar una vez con Google para crear la cuenta verificada.
2. Configurar `ADMIN_EMAIL` en el `.env` local con ese correo.
3. Ejecutar `npm run admin:init`, recargar la web y abrir **Empleados**.

El comando es explícito y repetible: crea la asociación de empleado y restaurante si faltan, sin duplicarlas ni sobrescribir datos existentes. Requiere una cuenta Google activa y verificada. Rechaza bajas, traslados de restaurante y un segundo administrador cuando ya existe otro activo; las altas posteriores se gestionan desde el panel.

| Variable opcional                     | Uso                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` | Nombre del empleado nuevo; Administrador Inicial por defecto              |
| `ADMIN_RESTAURANT_NAME`               | Restaurante a buscar o crear; Picasso por defecto                         |
| `ADMIN_RESTAURANT_ADDRESS`            | Dirección de un restaurante nuevo                                         |
| `ADMIN_RESTAURANT_ID`                 | Seleccionar un restaurante existente, necesario si hay nombres duplicados |

Las migraciones reconstruyen el catálogo de puestos. Los puestos no conceden permisos. Borrar el volumen elimina las cuentas y demás datos: este comando permite recrear el primer administrador, pero no recupera el historial.

La prueba aislada del comando forma parte de `bash scripts/validate-auth-suite.sh`. Ver [gestión de permisos](PERMISOS_AVANZADOS.md) para transferencia, bloqueo y protección del último administrador.
