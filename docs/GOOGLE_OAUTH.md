# Sign in with Google

## Configuration

1. Create a web application OAuth client in Google Cloud and configure the consent screen and test accounts where applicable.
2. Register the exact HTTPS callback, for example `https://localhost/api/auth/google/callback`. Include the port if it is not 443, and open the site using that same domain and port.
3. Configure the server's `.env`:

```dotenv
GOOGLE_OAUTH_CLIENT_ID=<cliente web>
GOOGLE_OAUTH_CLIENT_SECRET=<secreto>
GOOGLE_OAUTH_REDIRECT_URI=https://localhost/api/auth/google/callback
```

4. Run `docker compose up -d --build` and open `/entrar`. Check consent, return to `/cuenta`, refresh, and sign out.

Leaving all three variables blank disables Google. Partial or insecure configuration prevents startup. The secret stays in the backend. The frontend checks availability at runtime without a rebuild.

## Flow and API

| Route | Result |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/auth/providers`       | `{google: true/false}`                                                        |
| `POST /api/auth/google/start` | Authorization URL and temporary cookie |
| `GET /api/auth/google/callback` | Verifies the attempt, creates a session, and redirects to `/cuenta` or `/entrar?oauth=...` |

The flow uses OpenID Connect, PKCE S256, state, and nonce. The transaction lasts ten minutes and can be used once. The HttpOnly/Secure cookie `__Host-picasso_oauth` binds it to the browser. The backend verifies the signature, issuer, audience, expiration, and verified email. The callback prevents caching and referrer disclosure. Nginx omits its parameters from logs.

Identity comes from the provider and `sub`. New accounts are public. A matching email does not automatically link a Google identity to a password account. Google access and refresh tokens are not stored. OAuth starts are subject to [authentication rate limits](AUTHENTICATION.md#rate-limits).

The `bash scripts/validate-auth-suite.sh` suite tests OAuth using an HTTPS test issuer and signed tokens. After changing credentials or the domain, also test sign-in with Google.
