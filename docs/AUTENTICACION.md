# Base de autenticación e integración pendiente

Origen: `origin/feat/authentication-backend`, commit `060c913`. Se incorpora a la rama propia `feature/authentication-integration`, creada desde `feature/privacy-terms`. La rama del autor se conserva sin cambios.

## Incluido en la base

- DTO de registro/login con email normalizado; registro con contraseña de 12 a 128 caracteres.
- Derivación scrypt con sal aleatoria y comparación segura de contraseñas.
- Tokens de sesión opacos; el contrato de persistencia conserva su hash y fecha de caducidad.
- Servicio de sesiones de siete días y revocación al cerrar sesión.
- Controlador con registro, login, logout y consulta de usuario actual.
- Cookie `picasso_session` HttpOnly, Secure y SameSite=Lax.
- Guard de sesión y cliente Google OpenID Connect con PKCE, state, nonce y verificación de email.
- Pruebas unitarias de esos componentes.

## Lo que todavía falta conectar

Los controladores de la base aún no se montan en la aplicación: falta un `AuthModule` registrado en `AppModule`. Los repositorios de usuarios y sesiones son interfaces, sin implementación Prisma. La base usa IDs de texto y el esquema actual usa IDs numéricos; hace falta un adaptador consistente y una migración para las sesiones.

Orden de integración:

1. Implementar los adaptadores Prisma de usuarios y sesiones y probar persistencia en una base aislada. Asignar los valores obligatorios de rol e idioma sin permitir que un registro público se conceda permisos administrativos.
2. Registrar el módulo de autenticación y verificar por HTTP registro, login, `/auth/me`, logout, caducidad y cookies en HTTPS.
3. Añadir el flujo del frontend y sustituir la identidad temporal de pedidos y el selector de roles por la sesión real.
4. Aplicar permisos por rol y restaurante a los endpoints y al chat HTTP/WebSocket; obtener el emisor de la sesión y comprobar acceso a las conversaciones.
5. Conectar los endpoints de Google OAuth y la persistencia temporal de su transacción, con credenciales/configuración del entorno. La clase cliente por sí sola no habilita el acceso con Google.
6. Actualizar privacidad y términos cuando se activen estos tratamientos.

## Verificación de incorporación

Compilación completa correcta; 319 pruebas de backend y 95 de frontend pasando. Estas pruebas no acreditan todavía un flujo de login persistente real. No se aplicaron migraciones a bases existentes.
