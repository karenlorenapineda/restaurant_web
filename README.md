# restaurant_web

Picasso es una aplicación académica de gestión de restaurante: carta pública, pedidos, inventario, personal, chat y relaciones entre empleados. React/Vite construyen la interfaz; NestJS organiza la API; PostgreSQL y Prisma guardan los datos y sus relaciones.

Frontend/backend integration, isolated test database and endpoint coverage:
[step-by-step guide](docs/INTEGRACION.md).

## Run locally

Requires Docker and Node.js >=22.12.0.

For the HTTPS deployment, copy `.env.example` to `.env`, set the database password/URL and generate `CHAT_ENCRYPTION_KEY` once with `openssl rand -hex 32`. Keep the key with private backups; do not commit it. Google OAuth is optional; configure its three variables together to enable it.

For direct local development, publish only the development database port and install dependencies:

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d database
npm ci
```

Set `apps/backend/.env` with the same database credentials, using `localhost:5432` in its `DATABASE_URL`, and the chat encryption key. The root `.env` retains `database:5432` for Docker. Never commit either file.

Before starting, inspect migration status:

```bash
cd apps/backend
npx prisma migrate status
```

Do not reset an existing database to resolve migration differences. Back up existing data and review migrations before applying them.

From the repository root:

```bash
npm run dev
```

Frontend: http://localhost:5173
Backend: http://localhost:3000/api/health

Deployment startup and legacy menu migration: [validated procedure](docs/DESPLIEGUE_Y_MIGRACION.md).

## Run everything with Docker

Set `DATABASE_URL` in the root `.env` to use `database:5432`:

```bash
docker compose up -d --build
```

Development PostgreSQL access is available only at `127.0.0.1:5432` with `compose.dev.yaml`.

Stop the development environment while preserving data:

```bash
docker compose -f compose.yaml -f compose.dev.yaml down
```

## Checks

```bash
npm run build
npm run test:ci
```

## Frontend modules: advanced search and three languages

This branch combines backend API integration with advanced search and three languages.
By default, menu and employee operations use the API. `VITE_DATA_MODE=demo` enables the independent frontend preview. Search runs on the fetched menu in the browser; no backend search endpoints are added.

- **Advanced search (1 point):** `/menu` and the menu section of `/empleados` support combined name/description search, category and COP price filters, name/price sorting, and pagination (6, 12 or 24 results). Employee management also filters availability; the public menu only shows available dishes. Search ignores accents and matches the original text and its translation in the selected language. Invalid price ranges show an error. Clear filters restores defaults.
- **Three languages (1 point):** Spanish, English and Portuguese are available in the header. The selection is stored locally and updates the document language. Navigation, forms, search controls, dashboard actions, accessible labels and feedback messages follow the selected language. Custom names, messages and descriptions remain user content rather than being automatically translated.

### Demonstration

1. With Node >=22.12, follow [the integration guide](docs/INTEGRACION.md) to run against the API, or use `VITE_DATA_MODE=demo npm run dev --workspace @picasso/frontend` for the standalone preview. Open `/menu`.
2. Search for a word from a dish name or description, combine category and price limits, and change sorting and page size. Clear filters and navigate between pages.
3. Open `/empleados`, choose the administrator preview, and repeat with the availability filter.
4. Switch ES / EN / PT in the header on the home, menu, order and employee pages. Change language while editing a draft to verify the fields are preserved.
5. Run `npm run build --workspace @picasso/frontend` and `npm run test:ci --workspace @picasso/frontend`.

The role selector belongs to the local demo. The connected panel uses real sessions and server permissions in development and production. See [the integration guide](docs/INTEGRACION.md) for the isolated test database and backend setup.

## Privacidad y términos

Las páginas públicas `/privacidad` y `/terminos` están enlazadas desde el pie de página y disponibles en español, inglés y portugués. También admiten `/privacy` y `/terms`, con o sin barra final.

Los textos describen el entorno académico actual, los datos de pedidos/empleados/chat, el almacenamiento local, los registros técnicos, la conservación y el alcance de las demostraciones. No hay un correo público confirmado: las consultas se dirigen al equipo mediante el canal que facilita el acceso. Deben revisarse al definir un responsable comercial, un contacto público, plazos de conservación o nuevas funciones.

Detalles y fuentes editoriales: [privacidad y términos](docs/PRIVACIDAD_Y_TERMINOS.md).

## Autenticación del backend

Registro, login, usuario actual y logout utilizan sesiones persistentes y cookies seguras. Migración, rutas, pruebas y límites: [autenticación](docs/AUTENTICACION.md). El frontend y los permisos de negocio están conectados.

Acceso del frontend: `/entrar`, `/registro` y `/cuenta`, en los tres idiomas. La sesión se confirma con el servidor y el panel conectado utiliza la identidad del propio empleado. HTTP y WebSocket verifican rol y restaurante; el panel conectado funciona también en producción para personal autorizado.

Registro y login tienen límites persistentes por origen y cuenta. Los excesos devuelven 429 con espera visible en los tres idiomas; las cuotas sobreviven al reinicio. Incluye migración y prueba aislada por HTTPS: [límites de acceso](docs/AUTENTICACION.md#límites-de-acceso).

Google OAuth conectado con estado/nonce/PKCE y sesión persistente. El botón aparece al configurar las credenciales del cliente web; sin aplicación de Google permanece deshabilitado. Activación y alcance de las pruebas: [Google OAuth](docs/OAUTH_GOOGLE.md).

Para configurar o recuperar el primer administrador: [Administrador inicial](docs/ADMIN_INICIAL.md).

## Interacción entre empleados

En `/empleados`, **Equipo y amigos** permite ver perfiles, enviar y responder solicitudes de amistad, consultar amigos y eliminar amistades. Desde un perfil se abre el chat y desde el chat se vuelve al perfil. Disponible en ES/EN/PT para personal activo del mismo restaurante. Detalles y validación: [perfiles y amistades](docs/api/employee-social-api.md).

## Permisos avanzados

Administración dispone de **Empleados**: consulta y edición de cuentas de empleados, roles Sala/Cocina/Administración, transferencia de administración, bloqueo y baja reversible con restauración. El alta por correo de Google sigue en Empleados. Siempre se protege al último administrador activo del restaurante. [Guía, API y pruebas](docs/PERMISOS_AVANZADOS.md).

## Perfil propio

El enlace **Mi perfil** del panel lleva a `/cuenta`. El personal activo puede consultar sus datos existentes (correo, puesto, rol, restaurante, incorporación y nacimiento cuando esté informado) y editar nombre, apellidos y teléfono. No permite modificar permisos ni incorpora subida de imágenes. Las cuentas públicas mantienen su vista de cuenta sin ficha laboral.

## Alcance frente a la evaluación de 42

El criterio mínimo son 14 puntos de módulos completamente demostrados, además de todos los requisitos obligatorios. Este PR integra autenticación, permisos, perfiles de empleados y amistades; no declara que el proyecto entero esté listo para defensa. [Revisión y evidencia del PR](docs/REVISION_42_PR.md). La ficha de perfil sin avatar ni estado de conexión no se presenta como el módulo completo de gestión de usuarios. La asignación de roles del equipo y contribuciones individuales para la defensa continúa pendiente de confirmación del equipo.

## HTTPS between gateway and backend

Docker Compose generates a persistent internal backend certificate with the backend-tls initialization service. NestJS reads BACKEND_TLS_CERT and BACKEND_TLS_KEY; Nginx verifies that certificate and the backend hostname for API and Socket.IO connections. The backend health check uses HTTPS and trusts the same certificate. Only the backend mounts the private-key volume; the gateway mounts the public certificate read-only.

Run `docker compose up -d --build` to apply the configuration without deleting database volumes. No additional .env values are required. The public localhost certificate is still self-signed, so browsers may continue to report an untrusted issuer. Local development outside Compose keeps HTTP when neither backend TLS variable is configured.
