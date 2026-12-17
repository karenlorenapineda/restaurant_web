# Initial administrator

When the database has no accounts, the first account created with a password or Google automatically receives the administrator role and an employee record linked to the restaurant. Later accounts are public. Inactive and soft-deleted accounts count, so losing all active administrators does not reopen initial registration. Concurrent registrations run serially within transactions. If multiple restaurants exist or the only one is inactive, initial registration is rejected to avoid linking the wrong restaurant.

Use the manual procedure when accounts already exist but there is no administrator:

1. Start with `docker compose up -d --build` and create an account at `/registro` with an email and password, or sign in with Google once.
2. Set `ADMIN_EMAIL` in the local `.env` to that email.
3. Run `npm run admin:init`, reload the site, and open **Employees**.

The command runs explicitly and can be repeated. It creates any missing employee and restaurant links without duplicating or overwriting data. It requires an active password account or a verified Google account. Password accounts need no Google configuration and retain their existing email verification status. The command rejects deactivated accounts, restaurant transfers, and creation of a second active administrator. Manage later enrollments from the panel.

If Node is unavailable on the host, set `ADMIN_EMAIL` and run:

```bash
sudo docker compose build backend
sudo docker compose run --rm --no-deps backend node scripts/initialize-admin.cjs
```

Sign out and sign back in using the same method. Only the first account in an empty database automatically becomes an administrator.

| Optional variable | Purpose |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` | New employee name. Defaults to `Administrador Inicial`. |
| `ADMIN_RESTAURANT_NAME` | Restaurant to find or create. Defaults to Picasso. |
| `ADMIN_RESTAURANT_ADDRESS` | Address of a new restaurant. |
| `ADMIN_RESTAURANT_ID` | Selects an existing restaurant. Required if names are duplicated. |

Migrations rebuild the position catalog. Positions do not grant permissions. Deleting the volume removes accounts and other data. This command can recreate the initial administrator but cannot recover history.

The isolated command test is part of `bash scripts/validate-auth-suite.sh`. See [permission management](ACCOUNT_PERMISSIONS.md) for transfers, blocking, and protection of the last administrator.
