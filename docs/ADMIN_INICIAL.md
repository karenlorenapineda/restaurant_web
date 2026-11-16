# Administrador inicial

La cuenta y su asociación de empleado se guardan en PostgreSQL. Borrar el volumen las elimina. Este procedimiento permite volver a crearlas; no recupera los demás datos borrados.

1. Arranca el proyecto con `docker compose up -d --build` y espera a que terminen las migraciones.
2. Entra una vez en la web con Google para crear tu cuenta verificada.
3. Configura `ADMIN_EMAIL` en el `.env` local con el correo de esa cuenta.
4. Ejecuta desde la raíz del repositorio:

```sh
npm run admin:bootstrap
```

Recarga la página y pulsa **Empleados**. La sesión existente adquiere los permisos de administrador al consultar de nuevo el servidor.

El `.env` queda fuera de los volúmenes de Docker y no se publica en Git. Después de borrar los volúmenes basta con repetir el inicio con Google y el comando, siempre que conserves ese archivo y sus credenciales OAuth. El comando nunca se ejecuta automáticamente al arrancar ni al registrarse.

## Opciones

- `ADMIN_FIRST_NAME` y `ADMIN_LAST_NAME`: nombre del empleado nuevo (por defecto, Administrador Inicial).
- `ADMIN_RESTAURANT_NAME`: restaurante que se busca o crea (por defecto, Picasso).
- `ADMIN_RESTAURANT_ADDRESS`: dirección al crear un restaurante; por defecto queda vacía para no inventar una dirección.
- `ADMIN_RESTAURANT_ID`: permite seleccionar un restaurante existente de forma inequívoca.

La operación es una única transacción y se puede repetir sin duplicar empleado, puesto o restaurante. Conserva las asociaciones y nombres existentes. Rechaza cuentas sin Google verificado, bajas, traslados de restaurante y la creación de un segundo administrador cuando ya hay otro activo. Para otros administradores se necesita una gestión explícita de usuarios y permisos.

Si hay varios restaurantes con el mismo nombre, configura su ID. Si ya existe otro administrador activo, utiliza esa cuenta para gestionar los accesos. El comando no cambia contraseñas ni solicita tokens de Google.

## Verificación aislada

`scripts/bootstrap-admin-smoke.cjs` requiere una base local vacía llamada `picasso_admin_bootstrap_test`, migrada previamente. Comprueba Google verificado, repetición concurrente, conservación de datos y rechazo de elevaciones indebidas. No utiliza la base habitual.

## Puestos disponibles después de recrear la base

Las migraciones incluyen el catálogo inicial: Administrador, Chef Ejecutivo, Jefe de Sala, Mesero, Bartender y Cajero. `docker compose up -d --build` vuelve a crearlos automáticamente en una base vacía, antes de arrancar el servidor. En una base existente se añaden solo los que falten, sin modificar IDs, nombres ni descripciones existentes. Los puestos no conceden permisos: el alta sigue eligiendo Sala o Cocina por separado.

Borrar el volumen sí elimina los datos almacenados. Este catálogo se reconstruye desde el repositorio; puestos personalizados, cuentas y empleados requieren restaurar una copia de seguridad o volver a crearse. No es necesario ejecutar el seed general de demostración.

## Protección del último administrador

El último administrador activo de cada restaurante no puede cambiar de puesto ni darse de baja desde las rutas de empleados. Puede editar datos de contacto y guardar su puesto actual. El servidor devuelve 409 si una operación lo dejaría sin esta protección; la interfaz deshabilita el puesto y la casilla Activo. Las bajas y cambios de puesto se serializan por restaurante para que dos bajas simultáneas no eliminen a todos los administradores. El puesto es distinto del rol: esta protección no crea un mecanismo nuevo para transferir administración. Las modificaciones directas a la base de datos quedan fuera de estos controles.
