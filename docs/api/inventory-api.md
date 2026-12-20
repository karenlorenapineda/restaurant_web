# Inventory API

Items such as glasses or napkins. Orders do not automatically deduct them. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. Active staff can read the shared catalog, and administrators can write to it. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/inventory

List all records. Returns `[]` when empty.

No request body.

**Response:**

```json
[
 {
  "id": 7,
  "const": "$200 COP",
  "name": "Vasos",
  "stock": "100",
  "threshold": "20",
  "unit": "ud"
 }
]
```

## POST /api/inventory

Create a record (201).

**Request:**

```json
{
 "name": "Vasos",
 "unitId": 3,
 "unitCost": 200,
 "currentStock": 100,
 "minimumStock": 20
}
```

**Response:**

```json
{
 "id": 7,
 "name": "Vasos",
 "unitId": 3,
 "unitCost": "200",
 "currentStock": "100",
 "minimumStock": "20"
}
```

## PATCH /api/inventory/7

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
 "id": 7,
 "name": "Vasos",
 "unitId": 3,
 "unitCost": "200",
 "currentStock": "3",
 "minimumStock": "20"
}
```

## DELETE /api/inventory/7

Permanently delete the record and return its previous contents (200).

No request body.

**Response:**

```json
{
 "id": 7,
 "name": "Vasos",
 "unitId": 3,
 "unitCost": "200",
 "currentStock": "100",
 "minimumStock": "20"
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
