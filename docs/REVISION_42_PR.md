# Revisión para PR a main — 16 de noviembre de 2026

## Veredicto y alcance

La rama integra la autenticación que todavía no estaba en main, además de las últimas fichas de empleados, permisos, perfiles y amistades. El PR debe describir este conjunto, no solamente el último formulario. Se ha incorporado `origin/main` (base revisada `e0ae630`) y resuelto el conflicto de pruebas conservando la cobertura de teléfono en pedidos y navegación entre perfil/chat de las dos ramas.

Listo para revisión técnica: las comprobaciones enumeradas abajo han pasado. Esto no certifica el aprobado del proyecto completo ni sustituye la defensa: la evaluación aportada exige al menos 14 puntos de módulos completos, todos los requisitos obligatorios y participación/documentación del equipo.

## Correcciones de esta revisión

- Integración de main sin eliminar el trabajo de analytics, actividad, búsqueda y pedidos de los compañeros.
- Sesión y rol de administración en el namespace Socket.IO `/analytics`; restaurante forzado desde la sesión, comprobación de origen y revocación antes de cada entrega, también con el socket inactivo después de logout.
- Rutas de actividad declaradas para administración; filtro por restaurante aplicado en todas las consultas e informes, incluidos los dos participantes de chat/amistades. Los cálculos de las métricas se conservan; cambia su alcance autorizado.
- Alta por correo vuelve a comprobar el administrador dentro de la transacción, usando el mismo bloqueo que los cambios de permisos.
- Validación de IDs mayores que PostgreSQL int32, rechazo de puesto `null`, nombres compuestos solo por espacios y respuestas de perfil mal formadas.
- Actualizar la lista sincroniza también el editor; no se vuelven a guardar un nombre o rol obsoletos sin que el usuario los vea.
- Cifrado de chat sin clave fija de producción: exige `CHAT_ENCRYPTION_KEY` desde el entorno, incluida su configuración en Compose y `.env.example`. Conservación de claves junto a backups documentada. La instancia habitual no tenía mensajes al configurar su clave privada; no se modificó ningún historial de chat.
- Prueba del administrador inicial actualizada al catálogo de puestos de las migraciones.
- Instrucciones de desarrollo corregidas para publicar el puerto de PostgreSQL únicamente con `compose.dev.yaml`; carga diferida de la página de actividad para evitar un paquete inicial innecesariamente grande.

## Evidencia reproducible

```sh
npm ci
npm run build
npm run test:ci
bash scripts/validate-auth-suite.sh
bash scripts/validate-employee-social.sh
```

Los scripts de integración requieren Docker, PostgreSQL 17, Node >=22.12 y OpenSSL. Crean bases nuevas con nombres concretos y puertos de base de datos dinámicos. No usan las bases habituales. Sus claves/contraseñas fijas son fixtures aisladas y no valores de producción. Prueban HTTPS y WSS con certificados validados, cookies, registro/login, OAuth firmado de prueba, persistencia, límites, permisos, perfil, ciclo de amistades, gestión de cuentas y revocación. Google real se había comprobado previamente; este repaso usa un emisor controlado y no automatiza el inicio de sesión personal de Google.

La aplicación se construye con Compose; la clave de cifrado y credenciales se configuran antes de desplegar. No deben publicarse `.env` ni copias de seguridad. La baja de cuentas es lógica, reversible y conserva historial; no se presenta como borrado físico de datos personales.

## Módulos seleccionados según la tabla del equipo

Esta tabla identifica el plan de 19 puntos, no una nota concedida. Solo se deben sumar módulos completos y demostrados durante la evaluación.

| Módulo                                        | Puntos previstos | Estado en esta revisión                                                                                 |
| --------------------------------------------- | ---------------: | ------------------------------------------------------------------------------------------------------- |
| Framework frontend y backend                  |                2 | React/Vite y NestJS integrados                                                                          |
| Interacción entre usuarios                    |                2 | Chat, perfiles y amigos de empleados probados                                                           |
| ORM                                           |                1 | Prisma y migraciones probados                                                                           |
| Notificaciones de creación, edición y borrado |                1 | No validado aquí                                                                                        |
| Colaboración en tiempo real                   |                1 | No validado aquí; un chat por sí solo no certifica este módulo adicional                                |
| Sistema de diseño                             |                1 | Diez componentes y documentación existentes                                                             |
| Búsqueda avanzada                             |                1 | Filtros, ordenación y paginación con pruebas                                                            |
| Gestión de archivos                           |                1 | No validado aquí                                                                                        |
| Tres idiomas                                  |                1 | ES/EN/PT; conservar textos propios de usuarios y datos laborales                                        |
| Gestión estándar de usuarios                  |                2 | Parcial: perfil editable disponible; avatar y estado de conexión pendientes                             |
| OAuth                                         |                1 | Google integrado; prueba real previa y pruebas OIDC de regresión                                        |
| Permisos avanzados                            |                2 | Roles, altas, fichas, bloqueo/baja/restauración, transferencia y último administrador probados          |
| Analítica de actividad                        |                1 | Trabajo de main conservado y permisos integrados; requiere demostración funcional del equipo            |
| Dashboard avanzado                            |                2 | Trabajo de main conservado y canal protegido; requiere demostración de todos los requisitos de la tabla |
| **Plan total**                                |           **19** | **No equivale a 19 puntos validados**                                                                   |

Los candidatos técnicos descritos como completos suman 11 puntos. Alcanzar los 14 requiere cerrar o demostrar los módulos restantes; no se suman los 2 puntos de gestión de usuarios por tener solo el formulario de perfil. El detalle vinculante de cada módulo debe contrastarse con el subject completo, además de la hoja de evaluación y la tabla proporcionadas.

## Pendiente para la defensa, fuera de este PR

- El equipo mantiene pendiente la confirmación de nombres/logins, roles PO/PM/Tech Lead/Developer, organización y contribuciones individuales. No se han inventado. El README de entrega deberá completarse con ellos.
- Validar el conjunto de módulos seleccionados con demostraciones completas que alcancen 14 puntos.
- Completar o dejar sin reclamar el módulo de gestión de usuarios: avatar y estado de conexión siguen fuera del alcance solicitado.
- Comprobación manual del conjunto en Chrome estable y en escritorio/móvil; los tests de interfaz no sustituyen esa revisión visual.

No se ha creado ni publicado un PR automáticamente con esta revisión.

## Resultado final de las comprobaciones

- 546 pruebas de backend y 226 de frontend: **772 superadas**.
- Compilación de producción completa superada; el paquete inicial queda por debajo del aviso de 500 kB tras separar la página de actividad. Prisma sigue mostrando su aviso de configuración de seed deprecada, que no es un error de ejecución.
- Suite aislada de autenticación, límites, OAuth y administrador inicial superada con las 12 migraciones actuales.
- Suite aislada de empleados, perfiles, amistades, cuentas, actividad y sockets superada, incluida revocación pasiva y descargas protegidas CSV/PDF.
- Compose desde una base vacía: migraciones, salud, recursos de frontend, rutas y registro con cookie Secure/HttpOnly verificados por HTTPS con certificado validado. El proyecto y volúmenes de prueba se eliminaron; no se borraron volúmenes habituales.
- Sin archivos `.env` versionados; backups excluidos. La búsqueda de firmas de claves privadas y secretos Google en archivos versionados no encontró coincidencias. No sustituye una auditoría externa completa.
- `origin/main` incorporado como ancestro; no quedan conflictos de fusión.

Cambio de configuración que debe destacarse en el PR: `CHAT_ENCRYPTION_KEY` pasa a ser obligatorio. Las instalaciones nuevas generan una clave privada; las existentes conservan su clave real. Un historial que usase la antigua clave implícita necesita una migración planificada antes de cambiarla, no regeneración automática. El servidor se niega a arrancar sin clave, evitando cifrar con un secreto público.
