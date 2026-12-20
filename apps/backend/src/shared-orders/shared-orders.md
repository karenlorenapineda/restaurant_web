# Shared table orders in real time

Several diners at a table can **edit the same order at the same time** and send it to the kitchen together.
This covers the _Real-time collaborative features_ module, including a shared workspace and live editing.

## How it works

1. A diner creates an order by selecting a table and entering their name. They receive a **six-character code**
   (excluding ambiguous characters 0/O and 1/I/L) and a link at `/mesa?codigo=XXXXXX`.
2. Other diners join with the code. Everyone can see who is connected.
3. Anyone can add dishes, change quantities, write notes, or remove lines. Changes appear immediately for everyone.
4. Anyone can select **Send to kitchen** to create **one** `dine_in` order through the existing
   `OrdersService`. Each line includes the diner's name in its notes.

## Design

- The **server is the source of truth**. Each change goes through the single-threaded `SharedOrdersService`,
  which orders updates and sends everyone the same numbered snapshot (`version`). Clients discard older snapshots.
- State is stored **in memory**, with no new tables or migrations. Nothing is written to the database until submission.
- Prices always come from the database. The client never sends them.
- Socket.IO namespace `/shared-orders`. Events with acknowledgments (`{status:"ok"}` or `{status:"error", message}`):
  `create`, `join`, `add-item`, `set-quantity`, `set-notes`, `remove-item`, `submit`, `leave`.
  The server broadcasts `session:update` (full state) and `session:closed` (`{reason}`) to the room.
- **Reconnection**: joining returns a secret token that restores the diner's place after a disconnect or
  refresh. The frontend keeps it in `sessionStorage`. Shared snapshots never include tokens.
- **Duplicate submission**: the order is locked (`submitting`) before creating the real order and reopened if creation fails.

## Limits and cleanup

| Limit | Value |
| ------------------------ | --------------------- |
| Open tables at once | 200 |
| Diners per table | 12 |
| Lines per order | 50 |
| Quantity per dish | 1–20 |
| Name / note | 30 / 140 characters |
| Events per connection | 40 per 10 seconds |
| Inactive table | Removed after 4 hours |
| Table with no connected diners | Removed after 30 minutes |
| Submitted order | Removed after 10 minutes |

A timer runs every minute to remove expired tables and send `session:closed` to anyone still connected.

## Configuration

- `SHARED_ORDER_RESTAURANT_ID`: restaurant that receives the order and notifications. When blank, it falls back to
  `ONLINE_ORDER_RESTAURANT_ID` or, if that is also unset, the only active restaurant. Configure the destination
  explicitly when several restaurants are active.
- `SHARED_ORDERS_CORS_ORIGIN` (defaults to `*`, as in chat): allowed Socket.IO origin.

## Known limitations

- Restarting the server loses open tables because the state is in memory. Multiple instances would require Redis.
- Anyone who knows the code can join without authenticating.
- Rejoining **without a token** (for example, in another browser) adds a new diner. The previous diner
  remains disconnected until the table closes.
- The displayed price is captured when the dish is added. The submitted order uses the current price.

## Verification

- Service unit tests cover limits, races between database queries and disconnects, expiration, and duplicate submission.
- Tests with **real sockets** (`socket.io-client`) against the Nest module cover six simultaneous diners,
  token reconnection, duplicate submission, event limits, and table closure.
- An end-to-end browser test with two diners verified that a single order was created.
- Mutation tests verified that the tests catch deliberately broken rules.
