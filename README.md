*This project has been created as part of the 42 curriculum by kpineda-, angnavar, dgomez-b, ifluxa-c, abaldelo.*

# Picasso · ft_transcendence

## Description

Picasso is a restaurant management web application. Customers can browse the public menu, place online orders or build one shared order from several devices at a table. Restaurant staff use a role-based workspace to manage the menu, recipes, stock, orders and employees, and to communicate through profiles, friendships and live chat. Administrators can manage accounts and view user activity reports.

## Instructions

### Run with Docker

You need Docker Engine or Docker Desktop with the Compose v2 plugin, OpenSSL for key generation, and a browser. Use Google Chrome for the 42 evaluation. The container builds use Node.js 22, PostgreSQL 17 and Nginx 1.28. Node.js and npm are needed on the host only for local development and tests.

1. From the repository root, copy the environment template and generate a chat key once.

   ```bash
   cp .env.example .env
   openssl rand -hex 32
   ```

2. In `.env`, set a private `POSTGRES_PASSWORD` and use the same credentials in `DATABASE_URL`. Keep `database:5432` as the Compose host and port. Use URL encoding for special characters in the URL password, or generate a random hexadecimal password. Paste the generated key into `CHAT_ENCRYPTION_KEY`. Keep the key with private backups so existing chat messages can still be decrypted. Keep `.env` out of Git.
3. Build and start the application with one command.

   ```bash
   docker compose up -d --build
   ```

4. Open [https://localhost](https://localhost) and check [the health endpoint](https://localhost/api/health). The local gateway serves a self-signed certificate. If you change `HTTPS_PORT`, use that port in both URLs. Compose applies Prisma migrations before starting the API.

   ```bash
   docker compose ps -a
   docker compose logs migrations backend gateway
   ```

5. On a fresh database, register the intended administrator first at `/registro`. The first account becomes administrator and receives an employee record. Open `/empleados` to configure the catalog and staff. The initial menu includes mango juice, a starter, and a main dish. Configure a table before testing a shared order. Use the [administrator guide](docs/INITIAL_ADMIN.md) for an installation that already contains accounts.
6. Google sign-in is optional. Configure the three `GOOGLE_OAUTH_*` values together and register the exact HTTPS callback at Google's end, including any custom port. When several restaurants are active, configure `ONLINE_ORDER_RESTAURANT_ID` and review the optional `SHARED_ORDER_RESTAURANT_ID`. See the [Google OAuth guide](docs/GOOGLE_OAUTH.md).

Use `docker compose down` to stop the stack and retain its data volumes.

### Local development and tests

Use Node.js 22.12 or later and npm. Set `apps/backend/.env` with the database credentials and chat key. Use `localhost:5432` in that file's `DATABASE_URL`, with `AUTH_TRUST_PROXY_HOPS=0`. Keep the root Compose URL pointed at `database:5432`. Start the database and wait for it to be healthy before migrating a fresh development database.

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d database
npm ci
cd apps/backend
npx prisma migrate deploy
npm run prisma:generate
cd ../..
npm run dev
```

Vite serves the frontend at `http://localhost:5173`, and the API health endpoint is at `http://localhost:3000/api/health`. For existing data or an isolated integration database, follow the [deployment and migration guide](docs/DEPLOYMENT_AND_MIGRATION.md) and [integration guide](docs/INTEGRATION.md).

```bash
npm run build
npm run test:ci
```

For a two-client check, open `/mesa` in two independent browser sessions, join the same table with its code, edit the shared cart from both sessions and verify that submitting creates one order in the staff panel. Use a second staff account to test chat, invitations and role-dependent actions.

## Team Information

| 42 login | Roles | Responsibilities |
| --- | --- | --- |
| `kpineda` | Product Owner, Developer | Define the product goals, prioritize features and develop the application. |
| `angnavar` | Technical Lead, Developer | Coordinate technical decisions and integration and develop the application. |
| `dgomez-b` | Project Manager, Developer | Coordinate tasks, progress and deadlines and develop the application. |
| `ifluxa-c` | Developer | Implement, integrate and test project features. |
| `abaldelo` | Developer | Implement, integrate and test project features. |

## Project Management

The integration notes record work on Git branches, a pull request and a merge that combined the frontend and backend. They also document API contracts and an isolated integration environment used to exercise both sides together. The role split is shown above. The team still needs to confirm how tasks were assigned and tracked, how often it met and which communication channel it used.

## Technical Stack

| Layer | Technology and rationale |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8 and Tailwind CSS 3. Shared components keep forms and panels consistent, TypeScript describes API data and Vite supports local development and static builds. |
| Backend | NestJS 11 and TypeScript. Modules separate orders, catalog, authentication and staff functions. Controllers and DTOs provide explicit HTTP contracts and validation. |
| Database | PostgreSQL 17 and Prisma 6. Foreign keys model orders, recipes and staff relationships. Decimal columns represent prices and stock, transactions support multi-record updates and Prisma keeps schema migrations in the repository. |
| Real-time and identity | Socket.IO 4 handles chat, shared orders and live updates. Accounts use persistent sessions and optional Google OAuth via openid-client. |
| Deployment and checks | Docker Compose builds the stack. Nginx serves the frontend and proxies the API and sockets over TLS. Jest and Vitest cover backend and frontend behavior. PDFKit generates reports. |

## Database Schema

PostgreSQL stores the data and [Prisma migrations](apps/backend/prisma/migrations/) create and update the tables. In Docker Compose, the `migrations` service runs `prisma migrate deploy` before the backend starts.

Names below are Prisma models. Most business IDs and foreign keys are `Int`. The [Prisma schema](apps/backend/prisma/schema.prisma) defines the physical table and column mappings.

| Area | Models, relationships and key fields |
| --- | --- |
| Identity and staff | `User` belongs to `UserRole` and `Language` and can have one `Employee` through unique `Employee.userId`. Each employee belongs to a `Restaurant` and an `EmployeePosition`. User fields include unique `email String`, optional `passwordHash String?` and `isActive Boolean`. |
| Catalog and stock | `MenuCategory` has many `MenuItem` rows with `price Decimal(10,2)`. `Recipe` joins dishes and `Ingredient` with `quantity Decimal(10,3)`. Recipes, ingredients and `InventoryItem` reference `UnitOfMeasure`, which has a `UnitType` and conversion factor. Stock and minimum stock use `Decimal(10,3)`. |
| Orders and accounting | `Order` belongs to a restaurant and can reference a `Table` and an employee. It stores `status OrderStatus`, `type OrderType`, `orderDate DateTime` and `total Decimal(10,2)`. `OrderDetail` links orders to dishes and stores quantity and unit price. `OrderDetailModification` records recipe exclusions, and `OrderStatusHistory` records transitions. `Payment` links an order to `PaymentMethod`, and `Bill` has a unique order reference. |
| Social and notifications | `Friendship` joins two users with a `RequestStatus`. `ChatMessage` links sender and receiver and stores encrypted text, send time and read state. `Notification` belongs to a user and stores an action, message and read state. |
| Sessions and files | `AuthSession` has a UUID, user reference, unique token hash, expiry and last-seen timestamp. `AuthRateLimit` stores counters and expiry, and `OAuthTransaction` stores temporary sign-in state. `StoredFile` has a UUID, optional user owner, MIME type and size. File bytes live in the uploads volume. |

Shared table carts live in memory until submission creates a regular order in PostgreSQL. Restarting the backend clears open carts.

## Features List

Feature authorship is pending team confirmation for every row. The components below identify where each feature is implemented.

| Feature | Behavior and entry point |
| --- | --- |
| Public site and menu | Landing page, available dishes, images and gallery. `/menu` has text search, category and COP price filters, sorting and pagination. Staff also filter by availability. |
| Online and shared ordering | `/pedido` submits orders to the server. `/mesa` lets diners join by code, edit the same cart and submit a single kitchen order. Online card processing is pending. |
| Staff operations | `/empleados` provides role-based views for administration, floor and kitchen staff. The API handles dishes, categories, recipes, ingredients, inventory, units, tables and restaurant records. Staff can drag order cards to valid status columns or use the status selector in the order details. The server deducts stock when an order moves from queued to preparing. |
| Accounts and staffing | Registration, password sign-in, optional Google sign-in, persistent sessions, employee records, account activation and deactivation, role changes and administrator transfer. |
| Profiles, social features and inbox | Profile editing, avatars, employee directory, friendship requests and presence, live direct chat with history, and staff notifications at `/empleados/notificaciones`. |
| File management | `/archivos` supports validated image and PDF uploads, progress feedback, previews and deletion, with server-side access checks. |
| Reports | `/actividad` shows administrator-only activity charts, insights and CSV/PDF downloads. The sales analytics API provides KPIs, aggregates, date filters, live snapshots and exports. The supplied frontend has no dedicated sales analytics dashboard. |
| Interface and public policies | Spanish, English and Portuguese selector, reusable UI components at `/design-system`, and privacy and terms pages linked from the footer. The footer also reports application and database health. |

## Modules

The team selected modules totaling **19 claimed points** (5 Major × 2 + 9 Minor × 1). This total reflects the selected modules and is subject to demonstration and validation. Module authorship is pending team confirmation.

| Module | Level | Implementation and purpose |
| --- | --- | --- |
| Frontend and backend frameworks | Major · 2 | React and NestJS separate the public and staff interface from API validation and restaurant workflows. |
| User interaction | Major · 2 | Staff profiles, friend lists and requests, and direct chat support communication during service. |
| Standard user management | Major · 2 | Registration and persistent sessions, editable profiles and avatars, and employee friendship and presence features. |
| Advanced permissions | Major · 2 | Managed accounts, role changes and soft deletion, with different server-authorized views and actions for staff roles. |
| ORM | Minor · 1 | Prisma models, typed queries and migrations keep persistent data aligned with the API. |
| Real-time collaboration | Minor · 1 | Diners jointly edit the same table order. The server serializes edits and guards final submission against duplicates. |
| Custom design system | Minor · 1 | Ten reusable UI components with shared colors, typography and icons. The showcase exposes interactive states. |
| Advanced search | Minor · 1 | Combined text, category and price filters, sort order and pagination help customers find dishes and staff manage the catalog. |
| File upload and management | Minor · 1 | Image and PDF workflows use client and server validation, progress, previews, access checks and deletion. |
| Three languages | Minor · 1 | The ES/EN/PT switcher persists the locale and updates the document language. Translation coverage needs a final review of all pages and messages. |
| Remote OAuth 2.0 | Minor · 1 | Optional Google sign-in adds an alternative to password authentication. |
| User activity analytics and insights | Minor · 1 | Admin-only KPIs, interactive charts and filters summarize sign-ups, messaging and handled orders, with CSV/PDF export. |
| Notification system | Minor · 1 | The staff inbox collects alerts for orders, chat, friendships and account management, among other workflows. Coverage of all required create, update and delete actions still needs verification. |
| Advanced analytics dashboard with data visualization | Major · 2 | The sales API provides KPIs, date filters, Socket.IO updates and CSV/PDF exports for restaurant reporting. The interactive sales dashboard still needs to be demonstrated, as the reviewed ZIP only includes a user activity dashboard. |

## Individual Contributions

Contributions below are supported by the repository’s Git history. Several features involved work from more than one team member.

### kpineda-

Implemented the initial containerized application structure and the authentication foundation: password hashing, registration and login validation, session tokens, cookies and protected routes. Added Google OAuth, role and restaurant permissions, account management and protection against removing the last active administrator.

Developed employee profiles, avatars, friendships, presence and notification workflows. Also implemented online checkout and verified TLS between the gateway and backend.

A key challenge was keeping account and employee permissions consistent. Server-side authorization, persistent sessions and administrator safeguards addressed this across the application.

*Representative commits:* c715dc2, 22d9354, 9c8b2b7, cb62985, 0c63657, f31d16c.

### angnavar

Built the initial frontend layout, employee panel and menu management interface. Developed the reusable design system and component gallery, advanced dish search and the Spanish, English and Portuguese interface.

Connected restaurant workflows to backend APIs and integrated login, registration and persistent sessions into the frontend. Added integration checks, deployment and migration fixes, privacy and terms pages, first-account administrator initialization and default category and unit initialization.

A key challenge was replacing frontend demonstration data with persistent API workflows. This was addressed through API integration, catalog-based selectors and checks covering database persistence and application restarts.

*Representative commits:* 5989ed3, 377123f, c7d4345, 26a0352, 01e3ab8, fc48e1c, db397f6.

### dgomez-b

Implemented file upload and management across the frontend and backend, including database metadata, Docker volume storage, file validation, previews and deletion.

Integrated dish image uploads into menu management and extended the file service to support that workflow.

A key challenge was coordinating persistent file storage with database records and the user interface. The implementation combined volume-backed storage, signature validation and a dedicated frontend upload flow.

*Representative commits:* d912432, 287dfef.

### ifluxa-c

Implemented the sales analytics backend, including aggregated metrics, date filters, demonstration data, CSV/PDF exports and real-time updates.

Developed the user activity analytics backend and /actividad dashboard, including charts, filters, insights and exports. Also implemented shared table ordering across the backend and /mesa frontend, with synchronized carts and automated tests.

A key challenge was handling concurrent edits and submissions from several diners. The shared-order service serializes changes and guards against duplicate final submissions.

*Representative commits:* eafb135, 542aa73, 8bad35a, 76f6416, 97f53af.

### abaldelo

Designed the relational database schema and Prisma migrations. Implemented the core backend modules for dishes, categories, recipes, ingredients, inventory, units, employees, restaurants and chat.

Added validation, shared unit conversion, Prisma error handling and automated service, controller and chat gateway tests. Improved transactional updates and protected inventory from duplicate deductions during order processing.

A key challenge was maintaining consistency between recipes, measurement units and stock. Compatible-unit validation, shared conversion logic, atomic updates and regression tests addressed these relationships.

*Representative commits:* 71b65f6, 5e21376, f7a93d9, a62a24d, cf76321, b89d873, 54e2117.

## Resources

- [React](https://react.dev/learn) and [Vite](https://vite.dev/guide/)
- [NestJS](https://docs.nestjs.com/) and [Socket.IO](https://socket.io/docs/v4/)
- [PostgreSQL](https://www.postgresql.org/docs/17/) and [Prisma ORM](https://www.prisma.io/docs/orm)
- [Docker Compose](https://docs.docker.com/compose/) and [Google OAuth 2.0](https://developers.google.com/identity/protocols/oauth2/web-server)
- Project references include [API contracts](docs/api/), [authentication](docs/AUTHENTICATION.md), [permissions](docs/ACCOUNT_PERMISSIONS.md), [shared orders](apps/backend/src/shared-orders/README.md) and [user activity](apps/backend/src/user-activity/README.md).

**AI use.** ChatGPT reviewed the subject and supplied repository snapshot to draft this README and its Spanish reading copy. This covered setup instructions, the database summary, the feature inventory and the module mapping. The team still needs to confirm any AI use during implementation, testing or earlier documentation.
