# Orders API

Orders and preparation progress. Send POST/PATCH as JSON (`Content-Type: application/json`). Requires an active staff session. The server takes `restaurantId` and `employeeId` from the session and rejects them in the request body. Front-of-house staff and administrators can create orders. All staff roles can view orders and apply valid transitions within their restaurant. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## POST /api/orders/online

**Order online** creates a queued pickup (`takeaway`) or delivery (`delivery`) order, including for guests. Send a name, phone number, delivery address when applicable, and a list of dishes with `itemId` and `quantity`. The server calculates the total and returns `id`, `orderDate`, `status`, and `total`.

Set the restaurant with `ONLINE_ORDER_RESTAURANT_ID`. If it is empty, the only active restaurant is used. If several are active, specify which one receives online orders. The order and its notifications for active staff are saved together. Each origin can make up to ten attempts every fifteen minutes.

## GET /api/orders

List orders for the session's restaurant, newest first. Returns [] when empty.

No request body.

**Response:**

```json
[
 {
  "id": 10,
  "type": "takeaway",
  "status": "queued",
  "customer": "Ana",
  "customerPhone": null,
  "tableOrLocation": "Para llevar",
  "total": "$25.000 COP",
  "createdAt": "2026-10-16T20:00:00.000Z",
  "items": [
   {
    "itemId": 5,
    "name": "Pizza",
    "quantity": 1,
    "unitPrice": "25000",
    "notes": null,
    "removedIngredients": []
   }
  ]
 }
]
```

## GET /api/orders/10

Get an order for the session's restaurant. An ID from another restaurant returns 404.

No request body.

**Response:**

```json
{
 "id": 10,
 "type": "takeaway",
 "status": "queued",
 "customer": "Ana",
 "customerPhone": null,
 "tableOrLocation": "Para llevar",
 "total": "$25.000 COP",
 "createdAt": "2026-10-16T20:00:00.000Z",
 "items": [
  {
   "itemId": 5,
   "name": "Pizza",
   "quantity": 1,
   "unitPrice": "25000",
   "notes": null,
   "removedIngredients": []
  }
 ]
}
```

## POST /api/orders

Create a queued order (201). The backend calculates prices and the total.

**Request:**

```json
{
 "type": "takeaway",
 "customerName": "Ana",
 "items": [
  {
   "itemId": 5,
   "quantity": 1
  }
 ]
}
```

**Response:**

```json
{
 "id": 10,
 "tableId": null,
 "customerName": "Ana",
 "customerAddress": null,
 "customerPhone": null,
 "restaurantId": 1,
 "employeeId": 1,
 "status": "queued",
 "type": "takeaway",
 "orderDate": "2026-10-16T20:00:00.000Z",
 "total": "25000",
 "orderDetails": [
  {
   "id": 30,
   "orderId": 10,
   "itemId": 5,
   "quantity": 1,
   "unitPrice": "25000",
   "notes": null,
   "modifications": []
  }
 ],
 "statusHistory": [
  {
   "id": 40,
   "orderId": 10,
   "status": "queued",
   "statusDate": "2026-10-16T20:00:00.000Z"
  }
 ]
}
```

## PATCH /api/orders/10/status

Change the status (200). Returns the record and history, omitting orderDetails.

**Request:**

```json
{
 "status": "preparing"
}
```

**Response:**

```json
{
 "id": 10,
 "tableId": null,
 "customerName": "Ana",
 "customerAddress": null,
 "customerPhone": null,
 "restaurantId": 1,
 "employeeId": 1,
 "status": "preparing",
 "type": "takeaway",
 "orderDate": "2026-10-16T20:00:00.000Z",
 "total": "25000",
 "statusHistory": [
  {
   "id": 40,
   "orderId": 10,
   "status": "queued",
   "statusDate": "2026-10-16T20:00:00.000Z"
  },
  {
   "id": 41,
   "orderId": 10,
   "status": "preparing",
   "statusDate": "2026-10-16T20:00:00.000Z"
  }
 ]
}
```

## DELETE /api/orders/10

Permanently deletes a cancelled order and its linked records (204). Requires an administrator from the order's restaurant. Returns 404 for an order outside that restaurant or an unknown ID, and 409 for an order that is not cancelled. Deletion does not restore stock.

## Statuses

| Current | Next |
|---|---|
| queued | preparing, cancelled |
| preparing | ready, cancelled |
| ready | completed, cancelled |
| completed / cancelled | None |

Moving to preparing deducts ingredients, converts units, and skips ingredients excluded through modifications.

## Fields

- `type`: required, one of dine_in, takeaway, or delivery. `tableId`: required for dine_in and disallowed otherwise. Use a positive ID of an existing table.
- `customerName`: optional nonempty name. `customerAddress` and `customerPhone`: nonempty text, required for delivery and optional otherwise.
- `items`: required nonempty array. Each line must include `itemId` (available dish) and `quantity` (integer ≥ 1).
- Optional line fields: `notes` (text) and `modifications` (an array of objects like `{ "recipeId": 20 }` to exclude recipe ingredients). Notes do not exclude ingredients automatically.
- PATCH accepts only `status`. Skipping or repeating statuses is disallowed.
- GET: `customer` = name or `Cliente general`, `tableOrLocation` = table number, `Para llevar`, or `Domicilio`, `createdAt` = ISO date, `total` = formatted COP, `items[].removedIngredients` = excluded ingredient names. `unitPrice` is a decimal string.
- POST/PATCH: `orderDate` is the date, `total` is a decimal string, and user, restaurant, table, and employee IDs are relations. `orderDetails` contains lines with `orderId`, `itemId`, quantity, price, and notes. Modifications include the recipe and ingredient when available. `statusHistory` entries contain id, orderId, status, and statusDate.
- Use GET /api/orders/:id to refresh the screen with the read response format.
- 401: invalid or missing session. 403: insufficient permissions. 400: invalid data or transition. 404: order or table not found. 409: another request changed the status.
