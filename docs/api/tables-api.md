# Tables catalog

`GET /api/tables` returns the existing tables, ordered by table number and ID:

```json
[{ "id": 42, "tableNumber": "Terraza 7", "capacity": 4 }]
```

The table catalog migration inserts six default tables (`M-01` through `M-06`) if the catalog is empty when it runs. It leaves existing tables intact. The order form displays the table number and capacity and sends the selected numeric ID as `tableId` in a `dine_in` order. The catalog is shared across restaurants.

Reading requires an active staff session. Administrators can add and edit tables in **Orders → Manage tables**. `POST /api/tables` creates a table and `PATCH /api/tables/:id` updates an existing table without changing its ID or order associations. Both accept `{ "tableNumber": "M-07", "capacity": 4 }`. The table number must be nonempty and at most 10 characters, and capacity must be a positive integer. Duplicate numbers return 409, and editing an unknown ID returns 404.
