# Acceso con Google

## Configuración

1. Crear un cliente OAuth de tipo aplicación web en Google Cloud y configurar el consentimiento y las cuentas de prueba si corresponde.
2. Registrar el callback HTTPS exacto, por ejemplo `https://localhost/api/auth/google/callback`. Incluir el puerto si no es 443 y usar el mismo dominio/puerto al abrir la web.
3. Configurar el `.env` del servidor:

```dotenv
GOOGLE_OAUTH_CLIENT_ID=<cliente web>
GOOGLE_OAUTH_CLIENT_SECRET=<secreto>
GOOGLE_OAUTH_REDIRECT_URI=https://localhost/api/auth/google/callback
```

4. Ejecutar `docker compose up -d --build` y abrir `/entrar`. Comprobar consentimiento, retorno a `/cuenta`, recarga y cierre de sesión.

Las tres variables vacías deshabilitan Google; una configuración parcial o insegura impide arrancar. El secreto permanece en el backend. La disponibilidad se consulta en ejecución y no exige recompilar el frontend.

## Flujo y API

| Ruta                            | Resultado                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/auth/providers`       | `{google: true/false}`                                                        |
| `POST /api/auth/google/start`   | URL de autorización y cookie temporal                                         |
| `GET /api/auth/google/callback` | Verifica el intento, crea sesión y redirige a `/cuenta` o `/entrar?oauth=...` |

Se usan OpenID Connect, PKCE S256, state y nonce. La transacción persiste diez minutos y se consume una sola vez, vinculada al navegador con la cookie HttpOnly/Secure `__Host-picasso_oauth`. Se verifican firma, emisor, audiencia, caducidad y correo verificado. El callback evita caché y referencia; Nginx omite sus parámetros de los registros.

La identidad se obtiene del proveedor y `sub`. Las cuentas nuevas son públicas; coincidir con el correo de una cuenta con contraseña no las vincula automáticamente. No se guardan access tokens ni refresh tokens de Google. El inicio está sujeto a las [cuotas de autenticación](AUTENTICACION.md#límites-de-acceso).

La suite `bash scripts/validate-auth-suite.sh` incluye OAuth con un emisor HTTPS de prueba y tokens firmados. Tras cambiar credenciales o dominio, comprobar también el acceso con Google real.
