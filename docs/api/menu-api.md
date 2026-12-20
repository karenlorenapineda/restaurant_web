# Menu API

Browse and manage dishes. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. The menu and featured dishes are public. Management requires active staff, and writes require an administrator. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/menu

Menu grouped by category. Includes all registered dishes.

No request body.

**Response:**

```json
[
 {
  "title": "Platos principales",
  "items": [
   {
    "id": 10,
    "name": "Pizza",
    "description": null,
    "price": "$25.000 COP"
   }
  ]
 }
]
```

## GET /api/menu/featured

Returns only featured dishes that are available.

No request body.

**Response:**

```json
[
 {
  "id": 10,
  "name": "Pizza",
  "description": null,
  "price": "$25.000 COP",
  "image": null
 }
]
```

## GET /api/menu/management

Returns all dishes for management, including active and inactive dishes.

No request body.

**Response:**

```json
[
 {
  "id": 10,
  "name": "Pizza",
  "description": null,
  "price": "$25.000 COP",
  "category": "Platos principales",
  "image": null,
  "active": true,
  "featured": false,
  "showImage": false,
  "recipe": null
 }
]
```

## POST /api/menu

Create a dish (201). Ingredients are optional.

**Request:**

```json
{
 "name": "Pizza",
 "price": 25000,
 "categoryId": 1,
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
 "id": 10,
 "name": "Pizza",
 "imageUrl": null,
 "description": null,
 "price": "25000",
 "categoryId": 1,
 "isAvailable": true,
 "internalRecipe": null,
 "isFavorite": false,
 "showImageInGallery": false,
 "recipes": [
  {
   "id": 20,
   "itemId": 10,
   "ingredientId": 5,
   "quantity": "250",
   "unitId": 1
  }
 ]
}
```

## PATCH /api/menu/10

Edit a dish and its existing recipes in one transaction (200).

**Request:**

```json
{
 "price": 25000,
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
{
 "id": 10,
 "name": "Pizza",
 "imageUrl": null,
 "description": null,
 "price": "25000",
 "categoryId": 1,
 "isAvailable": true,
 "internalRecipe": null,
 "isFavorite": false,
 "showImageInGallery": false,
 "recipes": [
  {
   "id": 20,
   "itemId": 10,
   "ingredientId": 5,
   "quantity": "250",
   "unitId": 1
  }
 ]
}
```

## DELETE /api/menu/10

Delete a dish with no associated orders (200).

No request body.

**Response:**

```json
{
 "id": 10,
 "name": "Pizza",
 "imageUrl": null,
 "description": null,
 "price": "25000",
 "categoryId": 1,
 "isAvailable": true,
 "internalRecipe": null,
 "isFavorite": false,
 "showImageInGallery": false
}
```

If the dish has orders, DELETE deactivates it and returns the record with `isAvailable: false` and `recipes`, preserving order history.

## Fields

- `name`: required in POST, nonempty text, up to 255 characters.
- `price`: required in POST, COP amount ≥ 0 with up to 2 decimal places. GET formats it, and writes return a decimal string.
- `categoryId`: required in POST, positive integer ID of an existing category.
- Optional fields: `description` and `imageUrl` (nonempty text), `internalRecipe` (instructions), `isAvailable` (boolean, default true), `isFavorite` and `showImageInGallery` (booleans, default false).
- `ingredients`: optional nonempty array. POST requires `ingredientId`, `quantity`, and `unitId` per entry. Quantity must be ≥ 0 with up to 3 decimal places. IDs must be positive and units compatible.
- PATCH: dish fields are optional. Each recipe requires `id`, accepts `ingredientId`, `quantity`, and `unitId`, and must belong to the dish.
- Responses: `id` identifies the dish, `recipes[].id` the recipe, and `recipes[].itemId` the dish.
- Management uses different field names: `active` = `isAvailable`, `featured` = `isFavorite`, `showImage` = `showImageInGallery`, `image` = `imageUrl`, `recipe` = `internalRecipe`, and `category` = name. `title` is the category name.
- Optional text fields can be null. GET returns [] when empty.
