# Employees API

Manage employees for the restaurant in the session. Send POST/PATCH requests as JSON (`Content-Type: application/json`). Replace example IDs with real IDs. Active staff can read. Only administrators can write, and only within their restaurant. See [permissions](../AUTHENTICATION.md#http-and-websocket-permissions).

## GET /api/employees

Administrators see active and inactive employees in their restaurant, including contact details. Front-of-house and kitchen staff see only active colleagues in the same restaurant, without `email` or `phone`. Returns [] when empty.

No request body.

**Response:**

```json
[
  {
    "id": 7,
    "name": "Ana Pérez",
    "phone": null,
    "active": true,
    "email": "ana@example.com",
    "position": "Mesero",
    "role": "Employee"
  }
]
```

## POST /api/employees

Create an employee linked to an active account with no employee record, within the session's restaurant (201). The user role stays the same. A different restaurant returns 403.

**Request:**

```json
{
  "userId": 12,
  "firstName": "Ana",
  "lastName": "Pérez",
  "restaurantId": 1,
  "positionId": 2
}
```

**Response:**

```json
{
  "id": 7,
  "userId": 12,
  "firstName": "Ana",
  "lastName": "Pérez",
  "phone": null,
  "restaurantId": 1,
  "positionId": 2,
  "birthDate": null,
  "hireDate": "2026-10-16T20:00:00.000Z",
  "terminationDate": null,
  "isActive": true
}
```

## PATCH /api/employees/7

Edit the submitted fields (200). An employee from another restaurant returns 404. The user and restaurant cannot be changed.

**Request:**

```json
{
  "firstName": "Ana",
  "positionId": 2
}
```

**Response:**

```json
{
  "id": 7,
  "userId": 12,
  "firstName": "Ana",
  "lastName": "Pérez",
  "phone": null,
  "restaurantId": 1,
  "positionId": 2,
  "birthDate": null,
  "hireDate": "2026-10-16T20:00:00.000Z",
  "terminationDate": null,
  "isActive": true
}
```

## PATCH /api/employees/7/activate

Activate an employee and clear the termination date (200).

No request body.

**Response:**

```json
{
  "id": 7,
  "userId": 12,
  "firstName": "Ana",
  "lastName": "Pérez",
  "phone": null,
  "restaurantId": 1,
  "positionId": 2,
  "birthDate": null,
  "hireDate": "2026-10-16T20:00:00.000Z",
  "terminationDate": null,
  "isActive": true
}
```

## PATCH /api/employees/7/deactivate

Deactivate an employee and record today's date as the termination date (200).

No request body.

**Response:**

```json
{
  "id": 7,
  "userId": 12,
  "firstName": "Ana",
  "lastName": "Pérez",
  "phone": null,
  "restaurantId": 1,
  "positionId": 2,
  "birthDate": null,
  "hireDate": "2026-10-16T20:00:00.000Z",
  "terminationDate": "2026-10-17T12:00:00.000Z",
  "isActive": false
}
```

## Fields

- POST requires `userId` (existing user with no employee record), `firstName` and `lastName` (nonempty text, up to 255 characters), `restaurantId` (existing restaurant), and `positionId` (existing position). IDs must be positive integers.
- Optional: `phone` (nonempty text, up to 255 characters) and `birthDate` (ISO date).
- PATCH accepts `firstName`, `lastName`, `phone`, `positionId`, and `birthDate`, all optional.
- Write response: `id` identifies the employee, `isActive` is the status, `hireDate` is the hire date, and `terminationDate` is the termination date. Dates use ISO format or null where applicable.
- GET: `name` combines first and last names, `active` is the employee status, `email` and `role` belong to the user, and `position` is the position name.

## Position catalog

`GET /api/employees/positions` returns existing positions as `[{ "id": 8, "name": "Cocina" }]`, sorted by name and ID, or `[]` when empty. It does not access or create user accounts. The employee form displays the position name and sends its numeric `positionId`. User account selection remains pending authentication integration; employee creation still requires an existing `userId`.
