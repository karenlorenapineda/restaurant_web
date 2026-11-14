# Acceso con Google OAuth

Rama `feature/authentication-integration`. El flujo de código de autorización está implementado sobre la base original del compañero y `openid-client` 6.8.6. Utiliza OpenID Connect para identificar al usuario y después crea la misma cookie de sesión persistente que el acceso con contraseña.

**Estado actual — 14 de noviembre de 2026:** el equipo ha configurado el cliente de Google en el `.env` local y OAuth está habilitado en la web habitual. Se han aplicado las diez migraciones y el inicio obtiene la URL de autorización con discovery real de Google. La prueba con una cuenta real se completó el 14 de noviembre: el botón volvió a `/cuenta` con sesión iniciada y una cuenta Google verificada, rol público y sesión persistente confirmados en el servidor. La implementación también está probada con un proveedor de prueba HTTPS, incluida la firma de tokens.

## Activación por el equipo

1. Crear un cliente OAuth de tipo **aplicación web** en un proyecto del equipo en Google Cloud. Configurar la pantalla de consentimiento y, si está en modo de pruebas, las cuentas de prueba que van a acceder. Seguir la [configuración oficial de Google](https://developers.google.com/identity/openid-connect/openid-connect#settingup).
2. Registrar como URI de redirección la URL pública HTTPS exacta del callback. Para el gateway habitual: `https://localhost/api/auth/google/callback`. Si se usa un puerto distinto de 443, incluirlo: por ejemplo, `https://localhost:18453/api/auth/google/callback`. Para un dominio del equipo, sustituir localhost por ese dominio. Google exige que coincida con la URI registrada; no añadir parámetros, fragmentos ni una barra final.
3. Configurar los tres valores en el `.env` del servidor:

   ```dotenv
   GOOGLE_OAUTH_CLIENT_ID=<ID del cliente web>
   GOOGLE_OAUTH_CLIENT_SECRET=<secreto del cliente>
   GOOGLE_OAUTH_REDIRECT_URI=https://localhost/api/auth/google/callback
   ```

   `.env.example` contiene únicamente nombres y campos vacíos. Compose pasa estas variables al backend; no se usan variables `VITE_` ni se incluye el secreto en el frontend. Las tres vacías deshabilitan Google; una configuración parcial o una URI insegura impide arrancar.

4. Desplegar la rama con sus migraciones y reiniciar el backend con esa configuración. La nueva migración `20261108120000_add_oauth_transactions` añade solo la tabla temporal de transacciones; no modifica cuentas existentes. Se aplicó a la base habitual el 14 de noviembre de 2026, después de verificar la actualización en una copia.
5. Abrir `/entrar` o `/registro` en esa misma dirección HTTPS. Aparecerá **Continuar con Google**. Verificar consentimiento, retorno a `/cuenta`, recarga de sesión, logout, cancelación y cuenta con correo ya registrado con contraseña. El dominio/puerto usado para iniciar debe coincidir con el configurado.

El flujo solo solicita `openid email profile`. No guarda access tokens ni refresh tokens de Google. Un usuario nuevo recibe el rol público, sin acceso de personal ni restaurante asignado. Una cuenta con contraseña del mismo correo no se vincula automáticamente: se indica que utilice su acceso existente.

## Rutas y sesión

| Ruta                            | Resultado                                                                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/providers`       | `{ "google": true/false }`, sin credenciales. `Cache-Control: no-store`.                                                         |
| `POST /api/auth/google/start`   | JSON `{ "url": "https://accounts.google.com/..." }` y cookie temporal. Protegido por origen y cuotas compartidas.                |
| `GET /api/auth/google/callback` | Comprueba el intento, canjea el código y crea la sesión. Redirige únicamente a `/cuenta` o `/entrar?oauth=<resultado conocido>`. |

La interfaz consulta la disponibilidad en ejecución; no requiere recompilar el frontend al configurar Google. El botón no envía el correo ni la contraseña del formulario. Impide inicios duplicados, muestra errores/espera en español, inglés y portugués, cancela peticiones al salir y permite volver a iniciar al regresar con Atrás. Los mensajes de retorno son traducidos y se retiran de la dirección. La sesión se recupera consultando el servidor al cargar `/cuenta`.

## Comprobaciones del servidor

- `state`, `nonce` y PKCE S256 aleatorios. El verificador se conserva solo en el servidor.
- Cookie temporal `__Host-picasso_oauth`: HttpOnly, Secure, SameSite=Lax, Path=/, sin Domain y duración de 10 minutos. La tabla guarda hashes del estado y del token de navegador, verificador y nonce temporales.
- El callback consume de forma atómica el intento solo si coinciden estado, navegador y caducidad. Un intento de otro navegador no elimina el intento legítimo. Los intentos sobreviven al reinicio y pueden consumirse desde otra instancia con la misma base. El último inicio en un navegador sustituye su cookie temporal; los anteriores caducan.
- El consumo ocurre antes del canje: un fallo posterior exige iniciar un intento nuevo. Cancelar también consume el intento. Se rechazan parámetros duplicados y valores excesivos.
- Discovery HTTPS de `https://accounts.google.com`, PKCE, estado/nonce, emisor, destinatario, caducidad y **firma RS256 verificada con JWKS** mediante `enableNonRepudiationChecks`. El correo debe ser válido y estar verificado.
- La identidad se busca por proveedor y `sub`, sin vincular por correo ni asignar privilegios. Dos primeros accesos concurrentes de la misma identidad reutilizan una única cuenta. Las cuentas desactivadas no obtienen sesiones.
- Caducidad de 10 minutos. Al arrancar y cada 5 minutos se limpian hasta 1000 transacciones caducadas. No se guardan códigos ni tokens de Google en la base o en localStorage.
- El callback devuelve `no-store` y `Referrer-Policy: no-referrer`. Nginx omite su query de los registros de acceso y conserva esa política, para no registrar códigos/estado. Las URLs de error no incluyen respuestas del proveedor ni información privada.
- Inicio de OAuth: 10 solicitudes por origen en 15 minutos y cuota general de 60 compartida con login/registro. No hay opción de configuración para usar identidades falsas ni emisores de prueba en producción.

## Verificación realizada

`scripts/oauth-integration-smoke.cjs` requiere Node >=22.12, OpenSSL, puertos 3005/18452 libres y una base **nueva, local y vacía** llamada `picasso_oauth_integration`. Compilar y ejecutar con `DATABASE_URL` apuntando únicamente a esa base desechable. Aplica migraciones y arranca/detiene backend y TLS temporales.

El script usa un proveedor de prueba con discovery, token endpoint y JWKS por HTTPS con certificado validado, tokens RS256 y comprobación de PKCE. Sustituye el transporte de Google mediante un preload exclusivo del proceso de prueba, sin añadir un proveedor alternativo a la aplicación. Incluye creación de sesión, cuenta pública, navegador incorrecto, repetición, reinicio, cancelación, caducidad, parámetros duplicados, nonce/audience/emisor/expiración/correo/firma inválidos, colisión con cuenta local, concurrencia, usuario desactivado y cuota de inicio. Esto no sustituye la prueba final con la aplicación real de Google.

También se comprobó la imagen de producción en el proyecto Docker aislado `picasso-oauth-ui-validation-20261108`, HTTPS 18453, con Google deshabilitado: disponibilidad, inicio rechazado sin crear cookie, callback controlado, query omitida de logs, política de referencia y frontend construido. No se hizo revisión visual en navegador ni se modificaron las bases habituales.

## Activación local — 14 de noviembre de 2026

- Copia de seguridad PostgreSQL validada antes de desplegar, guardada con permisos privados en `.local-backups/`. Ese directorio se excluye de Git y del contexto de construcción Docker.
- Las tres migraciones pendientes se comprobaron primero sobre una copia de la base: se conservaron las filas y columnas originales de 23 tablas.
- El primer arranque detectó que el volumen conservaba una contraseña PostgreSQL anterior. Tras autorización explícita, se guardó también la configuración anterior de roles y se alineó la cuenta interna con el valor ya configurado en `.env`. No se imprimieron credenciales.
- Web habitual actualizada y saludable. Diez migraciones aplicadas, `GET /api/auth/providers` devuelve `google: true` y `POST /api/auth/google/start` devuelve 201, destino Google, callback HTTPS esperado, PKCE S256 y cookie temporal Secure/HttpOnly.
- Acceso real con Google completado: retorno a `/cuenta`, sesión iniciada visible y cuenta verificada con rol público y sesión persistente confirmadas en el servidor. No se registran correos ni identificadores personales en este documento. Los otros proyectos de previsualización siguieron funcionando.

El menú tiene un único acceso «Empleados»: sin sesión abre el formulario de entrada, con personal autorizado abre el panel y con una cuenta pública abre su cuenta. El acceso al panel conserva su protección.
