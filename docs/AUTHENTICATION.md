# Authentication

Register and sign in with a password or [Google](GOOGLE_OAUTH.md). The frontend uses `/entrar`, `/registro`, and `/cuenta` in Spanish, English, and Portuguese. The server verifies the session. The employee panel requires active staff and an active restaurant.

## Routes

| Route | Result |
| ------------------------- | ------------------------------------------------ |
| `POST /api/auth/register` | Creates an account and session, returning `id` and `email` |
| `POST /api/auth/login` | Verifies credentials and creates a new session |
| `GET /api/auth/session` | Current identity and staff context, or 204 No Content without a valid session |
| `GET /api/auth/me` | Current user, or 401 if the session is invalid |
| `POST /api/auth/logout` | Revokes the session and removes the cookie (204) |

Registration normalizes the email and requires a password between 12 and 128 characters. The request accepts neither a role nor a restaurant. The first account in a database without accounts automatically receives administrator access and an employee record. Later accounts get the public role. The check and creation run in a locked transaction to prevent concurrent initial administrators. Passwords use scrypt and a random salt. PostgreSQL stores only the SHA-256 hash of the session token. The `picasso_session` cookie lasts seven days and uses HttpOnly, Secure, SameSite=Lax, and Path=/, with no Domain. The browser requires HTTPS. Credentials are not stored in localStorage.

Registration, login, and logout validate the origin. Sessions persist after restart and are revoked on logout or account blocking. Migrations are additive. Resolve duplicate emails or OAuth identities before applying them. Accounts are never merged automatically.

## HTTP and WebSocket permissions

`AccessPolicyGuard` blocks routes without an explicit policy. Health, the public menu, and authentication declare exceptions. The server reads the role, employee, and restaurant from the session, validates the origin of writes, and prevents caching internal responses.

Administrators manage accounts and the catalog. Front-of-house staff create orders. Kitchen staff view orders and apply permitted transitions. Chat requires active staff at the same restaurant. Reports and the `/analytics` channel require administrator access, limit data to the session's restaurant, and check revocation before delivering events.

See [permission management](ACCOUNT_PERMISSIONS.md), [initial administrator](INITIAL_ADMIN.md), and [profiles and friendships](api/employee-social-api.md).

## Rate limits

PostgreSQL persists counters and reserves attempts before credential validation. Each window lasts 15 minutes.

| Limit | Maximum |
| ------------------------------------------------------------ | -----: |
| Per origin: login, registration, and OAuth starts combined | 60 |
| Registrations per origin | 10 |
| Failed or in-progress logins per email and origin | 5 |
| Failed or in-progress logins per email across all origins | 30 |
| OAuth starts per origin | 10 |

A successful login releases only its email reservation. Reaching the limit returns 429 with `Retry-After` without extending the block or preventing session reads or logout. A storage failure returns 503. The interface shows the wait and never resends passwords automatically. Counters use pseudonymized SHA-256 keys, and expired entries are cleaned up gradually.

Use `AUTH_TRUST_PROXY_HOPS=0` for direct development and `1` behind Compose's single private Nginx proxy. Nginx overwrites `X-Forwarded-For`. Keep the backend private when it trusts one hop.

## Configuration and verification

`CHAT_ENCRYPTION_KEY` is required. Generate it once with `openssl rand -hex 32` and keep it with private backups. Existing installations must keep the original message encryption key. Changing it requires migrating history. The legacy 32-byte UTF-8 format is supported when explicitly configured.

```sh
npm run build
npm run test:ci
bash scripts/validate-auth-suite.sh
bash scripts/validate-employee-social.sh
```

Both integration suites require Docker, Node >=22.12, and OpenSSL. They create isolated temporary PostgreSQL databases. Keep them separate from the regular database. They cover persistence, rate limits, signed OAuth, permissions, concurrency, and revocation over HTTP/WebSocket.
