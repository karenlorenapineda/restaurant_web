# Chat API

One-to-one chat. Send HTTP POST as JSON (`Content-Type: application/json`). Requires a valid session cookie and active staff status. Users can chat only with active staff at their restaurant. Requests cannot include `senderId`. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## POST /api/chat/send

Save a private message (201). Use the sendMessage event for live delivery.

**Request:**

```json
{
 "receiverId": 2,
 "message": "Hola"
}
```

**Response:**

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

Message history in both directions, oldest first. One ID must be the authenticated user's and the other must belong to active staff at the same restaurant. Returns [] when empty.

No request body.

**Response:**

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

## Socket.IO (real time)

Connect to the same origin over HTTPS with the session cookie. Anonymous and cross-origin connections are rejected. The backend checks the session on connection, on every action, and before each delivery. Use the project's configured Socket.IO origin and path. /api is the HTTP prefix.

### join — register the current user's connection

Request:

```json
{
 "userId": 2
}
```

Acknowledgment:

```json
{
 "status": "joined",
 "room": "user_2"
}
```

`room` is an internal channel that delivers messages to the user's connections. It is not a group chat. Repeat join after reconnecting.

### sendMessage — save and deliver to the recipient

Request:

```json
{
 "receiverId": 2,
 "message": "Hola"
}
```

Sender acknowledgment:

```json
{
 "id": 10,
 "senderId": 1,
 "receiverId": 2,
 "message": "Hola",
 "sentAt": "2026-10-16T20:00:00.000Z"
}
```

### newMessage — event received by the recipient

Payload:

```json
{
 "id": 10,
 "senderId": 1,
 "receiverId": 2,
 "message": "Hola",
 "sentAt": "2026-10-16T20:00:00.000Z"
}
```

Send once through sendMessage to save and deliver live. Recipients who were offline can fetch the history with GET.

## Fields

- `senderId`: appears only in responses and comes from the session. Sending it returns 400 or a WebSocket `exception`.
- `receiverId`: user ID of an active coworker at the same restaurant, an integer from 1 to 2147483647.
- `message`: nonempty text, up to 4000 characters, with the same validation for HTTP and WebSocket. The backend encrypts it when saving and decrypts it on reads. The frontend uses plain text.
- `userId` in join must match the authenticated user. Joining another room is disallowed.
- `id`: message ID, used for deduplication. `sentAt`: ISO date.
- `status` and `room` acknowledge join.
- HTTP returns 401 for an invalid session, 403 for insufficient permissions or someone else's conversation, 400 for invalid data, and 404 for an unavailable coworker or one from another restaurant. WebSocket returns `exception` for rejected messages and disconnects invalid sessions. Closed or expired sessions stop receiving messages even if the socket remains open.
