# Administrador inicial

En una base sin ninguna cuenta, la primera cuenta creada (con contraseña o Google) recibe automáticamente el rol de administrador y una ficha de empleado asociada al restaurante. Las siguientes son cuentas públicas. Las cuentas inactivas o dadas de baja también cuentan: no se vuelve a activar este mecanismo por no quedar administradores activos. Los registros simultáneos se serializan dentro de una transacción. Si existen varios restaurantes o uno inactivo, se rechaza el registro inicial para evitar una asociación incorrecta.

El procedimiento manual siguiente sirve para una instalación que ya contiene cuentas pero todavía no tiene administrador:

1. Arrancar con `docker compose up -d --build` y crear una cuenta en `/registro` con correo y contraseña, o entrar una vez con Google.
2. Configurar `ADMIN_EMAIL` en el `.env` local con ese correo.
3. Ejecutar `npm run admin:init`, recargar la web y abrir **Empleados**.

El comando es explícito y repetible: crea la asociación de empleado y restaurante si faltan, sin duplicarlas ni sobrescribir datos existentes. Requiere una cuenta activa con contraseña o una cuenta Google verificada. No necesita configurar Google para cuentas con contraseña y no marca su correo como verificado. Rechaza bajas, traslados de restaurante y un segundo administrador cuando ya existe otro activo; las altas posteriores se gestionan desde el panel.

Sin Node instalado en el equipo, después de configurar `ADMIN_EMAIL`, ejecutar:

```bash
sudo docker compose build backend
sudo docker compose run --rm --no-deps backend node scripts/initialize-admin.cjs
```

Después, cerrar sesión y volver a entrar con el mismo método de acceso. Solo la primera cuenta de una base vacía recibe administración automáticamente.

| Variable opcional                     | Uso                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` | Nombre del empleado nuevo; Administrador Inicial por defecto              |
| `ADMIN_RESTAURANT_NAME`               | Restaurante a buscar o crear; Picasso por defecto                         |
| `ADMIN_RESTAURANT_ADDRESS`            | Dirección de un restaurante nuevo                                         |
| `ADMIN_RESTAURANT_ID`                 | Seleccionar un restaurante existente, necesario si hay nombres duplicados |

Las migraciones reconstruyen el catálogo de puestos. Los puestos no conceden permisos. Borrar el volumen elimina las cuentas y demás datos: este comando permite recrear el primer administrador, pero no recupera el historial.

La prueba aislada del comando forma parte de `bash scripts/validate-auth-suite.sh`. Ver [gestión de permisos](PERMISOS_AVANZADOS.md) para transferencia, bloqueo y protección del último administrador.
