# Deployment and legacy menu migration

## Start with a new database

Configure `.env` from `.env.example`. Point `DATABASE_URL` at `database:5432` and use matching PostgreSQL credentials. Run:

```bash
docker compose up -d --build
```

Compose waits for PostgreSQL, runs `prisma migrate deploy` in the `migrations` service, and starts the backend only if it succeeds. Nginx waits for the backend to become healthy. The migration service retains the tools it needs, while the runtime image drops development dependencies.

`HTTP_PORT` and `HTTPS_PORT` allow alternate ports. HTTP redirects preserve the path, query, and configured HTTPS port. The generated certificate is self-signed for localhost. Browsers must explicitly trust it to avoid warnings. Public deployments require a certificate for their domain.

The connected panel remains disabled in production while authentication is pending. Keep the development panel disabled on public services.

## Inspected legacy database

The database contains only `CategoriasMenu` (3 rows) and `ItemsMenu` (6 rows). It has neither the new Prisma history nor legacy orders to convert. The new tables use different names and columns.

This database was left untouched. A private copy of both tables was saved to `/tmp/picasso-legacy-menu-20261101.dump` in PostgreSQL custom format with permissions 600. This is a temporary local file. Keep a durable backup before changing the original database.

## Migration procedure

1. Back up the database and stop writes to capture a consistent snapshot.
2. Create a separate destination database and apply the Prisma migrations.
3. Restore the two legacy tables from the backup with `pg_restore --no-owner --no-privileges`, preserving their names.
4. In the destination database, run `scripts/migrate-legacy-menu.sql` with `psql -v ON_ERROR_STOP=1 -f scripts/migrate-legacy-menu.sql`.
5. Compare IDs, names, descriptions, images, prices, categories, and availability before switching the application to the new database.
6. Review the result before planning the connection change. Keep the original database available for rollback.

The script imports in one transaction, locks the tables during the import, and stops if the destination already has categories or dishes. It rejects incompatible values, preserves IDs, adjusts sequences, and keeps the old tables. The import is designed for the two inspected tables only.

## Verification on November 1, 2026

Isolated Docker project: `picasso-deploy-validation-20261101`, ports 18081/18444, independent volumes.

- Build and startup succeeded with a single `docker compose ... up -d --build`.
- All seven migrations applied automatically and the backend became healthy.
- HTTPS passed for the site, SPA routes, and API using explicit trust in the local certificate authority and keeping TLS verification enabled.
- HTTP redirected to HTTPS with the path, query, and alternate port intact.
- Secure WebSocket (WSS) connected through Nginx with certificate validation.
- The backup restore and import yielded 3 categories and 6 dishes. Comparing all fields in both directions found zero differences.
- A second import was rejected because the destination was populated, preserving its data.
- After stopping and restarting, all 9 records and 7 applied migrations persisted, and the API returned to a healthy state.
- The original database retained its 3 categories and 6 dishes.

Only the validation project was stopped, with its volumes retained. The original services kept running. The regular application was not switched to the migrated database, and a visual browser review was not performed.
