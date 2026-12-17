# Live integration validation on November 1, 2026

Branch: `feature/frontend-backend-integration`.

Result: **PASS** in `scripts/integration-smoke.cjs` with Node 22.23.3, PostgreSQL 17, and the repository's seven migrations.

## Isolation

A separate temporary container, `picasso-flow-validation-20261101`, was published only on `127.0.0.1:55434`. The usual database and the older `picasso-integration-test` container were left untouched. The successful full run used an empty schema called `flow_retry` in the temporary `picasso_integration` database.

The first run exposed an incorrect assumption: the script fetched the first employee in the list after deactivating an employee. The order is not guaranteed with multiple employees. The script was fixed to fetch by ID and rerun from an empty schema.

## Passed checks

- HTTP through the real Vite proxy (5175) connected to the temporary backend (3001).
- Live position and table catalogs, and creation and editing of an employee linked to an existing test user.
- Menu with null descriptions and decimal COP prices.
- Inventory create, update, read, and delete.
- Dine-in order with an existing table, cancelled before preparation without deducting ingredients.
- Delivery order with a server-calculated total and transitions through completion.
- Two concurrent preparation requests: only one succeeds, and ingredients are deducted once.
- Deactivating a dish with order history preserves its recipes and hides it from the public menu.
- Editing recipe quantities and activating or deactivating employees.
- Two Socket.IO clients connected via WebSocket through the frontend proxy, with message delivery and history.
- Messages stored encrypted in PostgreSQL.
- After restarting the backend, orders, stock, dishes, recipes, employees, tables, and chat history persisted. Clients could reconnect and send messages again.

## Limitations

This run validated services, storage, and the proxy without opening a browser, so visual interaction and responsive design were outside its scope. Authentication and permissions were still pending with their owner. Full Docker/HTTPS deployment and legacy data migration were separate and were not validated by this test.
