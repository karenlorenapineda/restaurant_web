# Categories API

Categories used to classify dishes. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. The shared catalog is public. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/categories

Get categories for the dish selector.

No request body.

**Response:**

```json
[
 {
  "id": 1,
  "name": "Platos principales",
  "description": null
 }
]
```

## Fields

- `id`: identifier to send as `categoryId` in menu requests.
- `name`: display name.
- `description`: description or `null`.
- Returns `[]` when empty.
