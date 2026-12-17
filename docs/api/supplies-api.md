# Supplies API

Ingredients used in recipes. Orders deduct them when they move to `preparing`. DELETE returns 409 and keeps ingredients that recipes still use. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. Active staff can read the shared catalog, and administrators can write to it. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/supplies

List all records. Returns `[]` when empty.

No request body.

**Response:**

```json
[
 {
  "id": 5,
  "const": "$4.000 COP",
  "name": "Harina",
  "stock": "2",
  "threshold": "0.5",
  "unit": "kg"
 }
]
```

## POST /api/supplies

Create a record (201).

**Request:**

```json
{
 "name": "Harina",
 "unitId": 2,
 "unitCost": 4000,
 "currentStock": 2,
 "minimumStock": 0.5
}
```

**Response:**

```json
{
 "id": 5,
 "name": "Harina",
 "unitId": 2,
 "unitCost": "4000",
 "currentStock": "2",
 "minimumStock": "0.5"
}
```

## PATCH /api/supplies/5

Edit only the submitted fields (200).

**Request:**

```json
{
 "currentStock": 3
}
```

**Response:**

```json
{
 "id": 5,
 "name": "Harina",
 "unitId": 2,
 "unitCost": "4000",
 "currentStock": "3",
 "minimumStock": "0.5"
}
```

## DELETE /api/supplies/5

Permanently delete the record and return its previous contents (200).

No request body.

**Response:**

```json
{
 "id": 5,
 "name": "Harina",
 "unitId": 2,
 "unitCost": "4000",
 "currentStock": "2",
 "minimumStock": "0.5"
}
```

## Fields

- `name`: required on creation, nonempty, at most 255 characters.
- `unitId`: positive integer ID of an existing unit, required on creation.
- `unitCost`: cost in COP per unit, required on creation. Must be ≥ 0, with up to 2 decimal places.
- `currentStock`: available quantity, optional on creation (default 0). Must be ≥ 0, with up to 3 decimal places. PATCH replaces the value.
- `minimumStock`: minimum threshold, optional on creation (default 0). Must be ≥ 0, with up to 3 decimal places.
- PATCH accepts all five fields as optional. Quantities and prices use the specified unit.
- `id`: record ID. POST/PATCH/DELETE return decimals as strings.
- GET uses different field names: `const` = formatted cost (literal API key), `stock` = `currentStock`, `threshold` = `minimumStock`, `unit` = abbreviation.
- Use `/api/units` to select units.
