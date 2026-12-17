# Recipes API

Ingredient quantities for each dish. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. Active staff can read the shared catalog, and administrators can write to it. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/recipes

List all recipes grouped by dish ID.

No request body.

**Response:**

```json
{
 "10": {
  "itemId": 10,
  "name": "Pizza",
  "ingredients": [
   {
    "id": 20,
    "ingredientId": 5,
    "unitId": 1,
    "quantity": "250",
    "supplyName": "Harina",
    "unit": "g"
   }
  ],
  "recipe": null
 }
}
```

## GET /api/recipes/10

Get recipes for dish 10. Returns `{}` when the dish or its recipes are missing.

No request body.

**Response:**

```json
{
 "10": {
  "itemId": 10,
  "name": "Pizza",
  "ingredients": [
   {
    "id": 20,
    "ingredientId": 5,
    "unitId": 1,
    "quantity": "250",
    "supplyName": "Harina",
    "unit": "g"
   }
  ],
  "recipe": null
 }
}
```

## POST /api/recipes

Add recipes to a dish without replacing existing recipes (201).

**Request:**

```json
{
 "itemId": 10,
 "ingredients": [
  {
   "ingredientId": 5,
   "quantity": 250,
   "unitId": 1
  }
 ]
}
```

**Response:**

```json
{
 "count": 1
}
```

## PATCH /api/recipes

Edit recipes in one transaction (200).

**Request:**

```json
{
 "ingredients": [
  {
   "id": 20,
   "quantity": 250
  }
 ]
}
```

**Response:**

```json
[
 {
  "id": 20,
  "itemId": 10,
  "ingredientId": 5,
  "quantity": "250",
  "unitId": 1
 }
]
```

## DELETE /api/recipes

Delete recipes by ID (200). Returns the records found and ignores unknown IDs.

**Request:**

```json
{
 "ids": [
  20
 ]
}
```

**Response:**

```json
[
 {
  "id": 20,
  "itemId": 10,
  "ingredientId": 5,
  "quantity": "250",
  "unitId": 1
 }
]
```

## Fields

- `itemId`: positive dish ID, required in POST. The GET path uses the same ID as `dishId`.
- `ingredients`: nonempty array required in POST/PATCH. POST requires `ingredientId`, `quantity` (number ≥ 0, up to 3 decimal places), and a compatible `unitId`.
- PATCH requires `ingredients[].id` (recipe ID) and accepts the other three fields as optional. Send compatible quantities and units.
- DELETE requires `ids`: a nonempty array of positive integers. Order references may prevent deletion.
- GET: numeric string key = dish ID, `name` = dish name, `supplyName` = ingredient, `unit` = abbreviation, `recipe` = instructions or null.
- An ingredient's `id` identifies the recipe and can be used as `recipeId` in order modifications. `quantity` is a decimal string.
- `count`: number of recipes created. Edit instructions through the menu API with `internalRecipe`.
