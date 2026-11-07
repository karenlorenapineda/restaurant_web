# Chat API

Chat exclusivamente de uno a uno, sin grupos. Enviar HTTP POST como JSON (`Content-Type: application/json`). Requiere cookie de sesión válida y personal activo. Solo permite conversaciones del propio usuario con personal activo de su restaurante; no acepta `senderId` en peticiones. Ver [permisos](../AUTENTICACION.md#permisos-http-y-websocket).

## POST /api/chat/send

Guardar mensaje privado (201). Para entrega en vivo, usar el evento sendMessage.

**Enviar:**

```json
{
  "receiverId": 2,
  "message": "Hola"
}
```

**Devuelve:**

```json
{
  "id": 10,
  "senderId": 1,
  "receiverId": 2,
  "message": "Hola",
  "sentAt": "2026-10-16T20:00:00.000Z"
}
```

## GET /api/chat/conversation/1/2

Historial en ambas direcciones, del más antiguo al más reciente. Uno de los IDs debe ser el del usuario autenticado y el otro, personal activo del mismo restaurante. Sin mensajes: [].

Sin body.

**Devuelve:**

```json
[
  {
    "id": 10,
    "senderId": 1,
    "receiverId": 2,
    "message": "Hola",
    "sentAt": "2026-10-16T20:00:00.000Z"
  }
]
```

## Socket.IO (tiempo real)

Conectar al mismo origen por HTTPS con la cookie de sesión; se rechazan conexiones anónimas y de otro origen. El backend verifica sesión al conectar, en cada acción y antes de cada entrega. Usar el origen/path de Socket.IO configurado en el proyecto; /api es el prefijo HTTP, no el path del socket.

### join — registrar la conexión del propio usuario

Enviar:

```json
{
  "userId": 2
}
```

Confirmación:

```json
{
  "status": "joined",
  "room": "user_2"
}
```

`room` es un canal interno para entregar mensajes a las conexiones del usuario; **no es un grupo de chat**. Repetir join al reconectar.

### sendMessage — guardar y entregar al receptor

Enviar:

```json
{
  "receiverId": 2,
  "message": "Hola"
}
```

Confirmación al emisor:

```json
{
  "id": 10,
  "senderId": 1,
  "receiverId": 2,
  "message": "Hola",
  "sentAt": "2026-10-16T20:00:00.000Z"
}
```

### newMessage — evento recibido por el receptor

Datos:

```json
{
  "id": 10,
  "senderId": 1,
  "receiverId": 2,
  "message": "Hola",
  "sentAt": "2026-10-16T20:00:00.000Z"
}
```

Para guardar y entregar en vivo, enviar una vez mediante sendMessage. Si el receptor está desconectado, recupera el historial por GET.

## Campos

- `senderId`: aparece solo en respuestas, derivado de la sesión. Incluirlo al enviar provoca 400 o `exception` en WebSocket.
- `receiverId`: ID de usuario de un compañero activo del mismo restaurante, entero entre 1 y 2147483647.
- `message`: texto no vacío, máximo 4000 caracteres; validación igual en HTTP y WebSocket. Backend cifra al guardar y descifra al consultar; frontend usa texto plano.
- `userId` en join: debe coincidir con el usuario autenticado. No permite unirse a otra sala.
- `id`: ID del mensaje; usar para evitar duplicados. `sentAt`: fecha ISO.
- `status` y `room` son confirmación técnica de join.
- HTTP: 401 sesión inválida; 403 sin permisos o conversación ajena; 400 datos inválidos; 404 compañero no disponible o de otro restaurante. WebSocket devuelve `exception` para mensajes rechazados y desconecta sesiones inválidas. Una sesión cerrada o caducada no sigue recibiendo mensajes aunque el socket permanezca abierto.
