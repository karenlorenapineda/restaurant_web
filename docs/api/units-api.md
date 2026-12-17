# Units API

Unit catalog for ingredients, inventory, and recipes. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. Active staff can read the shared catalog. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/units

Get units for a selector.

No request body.

**Response:**

```json
[
 {
  "id": 2,
  "abbreviation": "kg",
  "name": "Kilogramo",
  "type": "weight",
  "baseFactor": "1000"
 }
]
```

## Fields

- `id`: value to send as `unitId`.
- `abbreviation`: display symbol.
- `name`: full name.
- `type`: `weight`, `volume`, or `count`.
- `baseFactor`: conversion factor as a decimal string.
- Send quantities in the selected unit: `1` with kg means 1 kg. Returns `[]` when empty.
