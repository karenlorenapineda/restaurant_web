# Frontend and backend integration

## 1. Update the branch

Merge `8f831ab` brought `origin/main`, including PR #13, into `chore/frontend_basic_design`. It retained Portuguese, the design system, and the demo screens. The README was the only conflict. The resolution kept instructions from both sides and corrected local startup.

The supplied specifications are in `docs/api/`. They were checked against controllers, DTOs, and services because GET and POST return different formats.

## 2. Separate API access from screens

- `src/api/client.ts`: JSON requests, HTTP errors, cancellation and timeouts, response validation, and COP amount conversion.
- `src/api/menu.ts` and `usePublicMenu.tsx`: menu reads, loading and error states, and refresh after changes.
- `src/api/orders.ts`: order creation and valid status transitions.
- `src/api/recipes.ts`: validation for grouped recipes and their IDs.

HTTP URLs are relative (`/api/...`) and Vite and Nginx forward them to the backend. Socket.IO uses `/socket.io`.

## 3. Connect the workflows

| Screen | Data source and writes |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| Home and menu | GET `/menu` uses saved images and gallery settings and shows up to three available dishes on the home page |
| Online order | GET `/menu`, POST `/orders`, and the server supplies the ID and total |
| Dishes | GET `/menu/management`, `/categories` and POST/PATCH/DELETE `/menu` |
| Supplies and inventory | GET/POST/PATCH/DELETE for each module, with units from `/units` |
| Internal orders | GET `/orders`, POST `/orders`, PATCH `/orders/:id/status`, with exclusions by `recipeId` |
| Recipes | GET/POST/PATCH/DELETE `/recipes`, with quantity and unit editing |
| Employees | GET/POST/PATCH `/employees` and dedicated activation and deactivation routes |
| Staff chat | GET history and Socket.IO `join`, `sendMessage`, and `newMessage` |

The connected panel restores the original design, including the administrator, front-of-house, and kitchen views, sidebar, dish metrics, forms, board, and conversations. It reuses `MenuManagement`, `SuppliesManagement`, `EmployeesManagement`, `OrdersManagement`, and `ChatManagement`. `useConnectedPanel` and `api/employeePanel.ts` handle connectivity. The front-of-house and kitchen views retain their options and read fields. In API mode, identity and view come from `/auth/session`. The selector is available only in the local data demo. Endpoints check the session, role, and restaurant on the server. See the [permissions policy](AUTHENTICATION.md#http-and-websocket-permissions).

Forms retain Button, Input, Select, Field, and Panel. **Save** submits changes and buttons are disabled while the request runs. A successful write refreshes data from the server. If the write fails, the form retains the input and displays the error. If the write succeeds but the list refresh fails, the UI tells the user to avoid submitting again.

The backend calculates prices and totals and deducts ingredients when an order moves from `queued` to `preparing`. The frontend sends neither totals nor stock updates. It shows the five actual states without skipping steps: `queued → preparing → ready → completed`, with cancellation from nonterminal states. It displays 409 conflicts without treating the transition as successful.

Real orders are confirmed only after a valid server response and are never stored in localStorage. Language selection stays local. Online payment is pending. The connected flow reviews and submits orders without displaying or collecting card details.

## 4. Minimal backend changes

GET `/api/menu` filters unavailable dishes and returns `image`, `available`, `featured`, and `showImage` alongside the previous fields. The API retains `featured` for compatibility, although the UI no longer uses it. The other fields let the home page and menu display saved settings and prevent selection of dishes the server would reject. The response omits internal recipes. The test was updated without schema or migration changes.

To support the original forms, GET `/employees` adds `userId`, `firstName`, `lastName`, `positionId`, and `restaurantId`. GET `/menu/management` adds `categoryId`, and GET `/supplies` and `/inventory` add `unitId`. Existing fields, models, and migrations stay the same. Chat uses the employee directory's `userId`.

Management converts formatted GET costs (`const`, the literal API key) to numbers before PATCH. Categories and units are selected by ID. Duplicate names or abbreviations require an explicit choice.

## 5. Start with a new isolated database

**The existing database contains legacy tables and was left untouched.** Avoid running `migrate reset` or applying the new migration history until you have prepared a migration for its data.

To test independently, run from the repository in Ubuntu/WSL with Node >=22.12:

```bash
npm ci
docker run -d --name picasso-integration-test \
  -e POSTGRES_PASSWORD=local_test_only \
  -e POSTGRES_USER=picasso \
  -e POSTGRES_DB=picasso_integration \
  -p 127.0.0.1:55433:5432 \
  -v picasso_integration_data:/var/lib/postgresql/data postgres:17-alpine
```

If the container already exists, use `docker start picasso-integration-test` if it is stopped. Wait for it to be ready:

```bash
docker exec picasso-integration-test pg_isready -U picasso
```

Prepare only that database:

```bash
export DATABASE_URL='postgresql://picasso:local_test_only@localhost:55433/picasso_integration'
npx prisma generate --schema apps/backend/prisma/schema.prisma
npx prisma migrate deploy --schema apps/backend/prisma/schema.prisma
INTEGRATION_TEST_PASSWORD="<local password of 12–128 characters>" node scripts/seed-integration.cjs
PORT=3001 npm run start:dev --workspace @picasso/backend
```

In another terminal:

```bash
BACKEND_PROXY_TARGET=http://localhost:3001 npm run dev --workspace @picasso/frontend -- --port 5175
```

Open `http://localhost:5175` and `http://localhost:5175/empleados`. The seed prints test IDs for chat, a position, and a table. It runs only on `picasso_integration`, preserves existing records, and can be repeated. The credentials above are for that test database only.

The test database uses the separate `picasso_integration_data` volume. Stopping the container preserves records and photo paths. Use it only for test data. The original Docker services remain separate. After rebooting, start the backend and Vite again with the commands above. Vite serves local files while it runs.

Reference images in `apps/frontend/public/images` with paths such as `/images/Nombre.png`, preserving case. Exclude disk paths and `public/` from URLs. In API mode, each dish needs its `imageUrl` and gallery setting. A photo on disk does not create a dish in the database.

The proxy still defaults to `localhost:3000` for the regular backend. Starting with legacy data requires a reviewed data migration and a backup. Run the new frontend with the updated backend image.

## 6. Demo mode and deployment

The default mode calls the APIs. To explore the older screens without a backend, start Vite with `VITE_DATA_MODE=demo`. Network failures surface as errors instead of falling back to sample data.

The connected panel also uses real sessions in production. HTTP and WebSocket permissions are checked on the server. `VITE_ENABLE_DEV_PANEL` applies only to local demo views and grants no backend permissions.

API mode hides the public demo chat widget because the backend only supports conversations between existing users. Staff chat keeps the original directory and conversations. The sender comes from the authenticated session, and the user selects only the recipient. Requests use user IDs. On reconnect, the client runs `join` again, fetches history, and deduplicates messages by ID.

## 7. Backend limitations and follow-up

- Authentication and role and restaurant permissions are integrated. Orders take the employee and restaurant from the session. Rate limits and the Google OAuth flow are integrated and need a real Google application configured. See [authentication](AUTHENTICATION.md).
- The user catalog and management depend on the authentication module. Get positions with GET `/api/employees/positions`. Creating an employee requires an existing `userId` and a position from the catalog. The UI does not create users or edit emails or roles through nonexistent endpoints.
- Employee GET now returns separate first and last names in addition to the full name. PATCH receives those fields without splitting compound names. Clearing a saved phone number is unsupported, so the form displays an error and keeps the data.
- Existing recipe changes are sent with the dish. Ingredient additions and removals use separate requests. If one fails after saving the dish, the UI reports the partial result and reloads the data to avoid accidental duplicates.
- GET `/api/tables` returns existing table numbers and capacities. Dine-in orders require a table selected from the catalog. An empty catalog prevents confirmation. The table model is global and has no restaurant association.
- The API does not support editing dishes or quantities on submitted orders or restoring stock when cancelling after preparation. The UI does not simulate these operations.
- Order creation has no idempotency key. The UI blocks double clicks. After a network interruption, check the panel before resubmitting.
- Migrate legacy records without losing them. Tests on an empty database do not validate migration from the old database.
- New descriptions and user messages are displayed as entered and are not translated automatically.
- Analytics #12 was outside this integration and was not in `main`.

## Search and languages in connected mode

The public menu and dish management share text search, category and COP price range filters, sorting, and pagination. The browser searches API data locally, with no new endpoints or server-side pagination. The panel also filters availability. The public menu lists only available dishes.

Controls and messages follow the selected language (Spanish, English, or Portuguese). Switching languages preserves filters and drafts. Requests keep the same category, unit, ingredient, and dish IDs regardless of display label.

## 8. Checks

```bash
npm run build
npm run test:ci
```

Run the live HTTP and Socket.IO test on a **freshly created and migrated `picasso_integration` database before seeding**:

```bash
DATABASE_URL='postgresql://picasso:local_test_only@localhost:55433/picasso_integration' \
  node scripts/integration-smoke.cjs
```

The script checks ports 3001 and 5175, starts a temporary backend and API-mode Vite, and stops both afterward. HTTP and WebSocket requests go through Vite's proxy. It checks CRUD, decimal totals, concurrent stock changes, statuses, disabling dishes with history, recipes, employee creation and editing, position and table catalogs, and chat history and delivery. It restarts the backend and checks persistence and delivery after reconnect. Use an isolated test database.

This test uses real services and PostgreSQL. It does not open a browser or visually validate the interface. See the [integration validation results](INTEGRATION_VALIDATION.md).

## Deployment and legacy data

Docker runs migrations in a service before starting the backend. Legacy menu migration was checked on an isolated copy, and the original database remains intact. See the [deployment and migration procedure](DEPLOYMENT_AND_MIGRATION.md).

The original integration test now uses persistent fixture sessions within its disposable database instead of a fixed identity. Chat sends no `senderId`. `auth-integration-smoke.cjs` validates registration and browser cookies, and `permissions-integration-smoke.cjs` validates permissions and WebSocket over TLS. For interactive seeding, set `INTEGRATION_TEST_PASSWORD` and sign in over HTTPS as `one@integration.local` or `two@integration.local`. The seed updates only those test accounts within `picasso_integration`.

Registration and login now use shared PostgreSQL counters and can return 429 with `Retry-After`. The frontend displays the wait and does not retry automatically. Apply migration `20261107210000_add_auth_rate_limits` with the updated backend. Compose keeps the backend private behind Nginx, which overwrites origin headers. Direct development does not trust them. See [rate limits](AUTHENTICATION.md#rate-limits).

Google uses the project's session and permission checks. Configuring the web client enables it at runtime. See [Google OAuth](GOOGLE_OAUTH.md) for instructions and tests.
