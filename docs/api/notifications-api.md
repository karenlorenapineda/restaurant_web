# Notifications

**Notifications** is in the **Employees** sidebar and at `/empleados/notificaciones`. The persistent inbox shows 25 notifications per page and lets users mark one or all as read. Text is available in Spanish, English, and Portuguese. For each notification, the API returns only its date, read status, and event type.

| Method and route | Result |
| ----------------------------------- | ------------------------------------------------------------------------------------------- |
| `GET /api/notifications?before=…` | Recent notifications for the current user, unread count, and next-page cursor |
| `PATCH /api/notifications/:id/read` | Marks the user's notification as read and returns the unread count. Another user's ID returns 404. |
| `PATCH /api/notifications/read-all` | Marks all of the user's notifications as read and returns the updated count |

Saved changes to employees, accounts, profiles, menu, inventory, supplies, recipes, orders, and friendships notify the person who made the change. Account creation, friend requests and responses, access changes, and chat messages also notify the relevant account. Private message text is not stored in notifications, and failed attempts do not produce notifications.

Recipient notifications for chat, friendship, account, and customer orders (online or shared table) are saved in the same transaction as the change. Deleting at least one recipe notifies the administrator who deleted it. Notifications confirming an administrative action are saved after that action. If only confirmation logging fails, the server keeps the successful response and logs the failure to prevent retrying a write that already took effect.

The isolated test `bash scripts/validate-employee-social.sh` covers persistence, account isolation, pagination, marking one or all notifications as read, and events from real workflows.
