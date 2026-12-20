# Restaurant API

Details of the project's single restaurant. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. Requires active staff and returns only the restaurant associated with the session. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/restaurant

Get the restaurant details.

No request body.

**Response:**

```json
[
 {
  "id": 1,
  "name": "Picasso",
  "address": "Calle 10",
  "isActive": true
 }
]
```

## Fields

- `id`: restaurant ID.
- `name`: name.
- `address`: address.
- `isActive`: status.
- Returns an array even when there is only one restaurant.
