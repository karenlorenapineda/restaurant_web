# User activity analytics

The `user-activity` module is separate from `analytics`. It calculates activity metrics
**using only existing data** (users, chat, friendships, and orders handled by employees).
It adds no tables or migrations.

## Endpoints

All endpoints use `GET` under `/user-activity`.

| Route | Response |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `/summary` | Period KPIs: total, active and verified users, signups, dormant users, messages, active chat users, friendships, and orders handled |
| `/signups-over-time` | Chart-ready signups grouped by `day`, `week`, or `month` |
| `/chat-activity-over-time` | Chat messages grouped by `day`, `week`, or `month` |
| `/users-by-role` | User count by role |
| `/top-active-users` | Most active users (`metric=messages` or `orders`, `limit` 1–50) |
| `/insights` | Automatic insights on trends, dormant users, unread messages, and peak time |
| `/export/csv` and `/export/pdf` | Export any of the six reports with `report=...` |

### Common filters

- `from`, `to`: ISO dates. A date-only `to` (`2026-08-31`) includes the entire day.
  Invalid dates (`2026-02-30`) are rejected. The default is the last 30 days.
- `restaurantId` (optional): see limitations.
- `groupBy`: `day` (default), `week`, or `month`.
- `limit` and `metric`: available only for `top-active-users`.
- `report`: `summary`, `signups-over-time`, `chat-activity-over-time`, `users-by-role`,
  `top-active-users`, `insights`.

## Definitions

- **Time window**: half-open interval `[from, end)` in **UTC**.
- **Dormant user**: last signed in more than 30 days ago
  (`DORMANT_AFTER_DAYS`).
- **Orders handled**: orders assigned to an employee that count as sales
  (cancelled orders are excluded, as in `analytics`).
- **Insights**: signup and chat trends against the preceding period of equal length
  (≥ +10% is positive, ≤ −10% is a warning, otherwise stable). Warnings also appear when ≥ 50%
  of users are dormant or > 30% of messages are unread. Insights report the peak hour and weekday
  for chat (UTC).

## Privacy

- Reports count messages without reading their encrypted contents.
- A masked email (`ma***@x.com`) is shown when a user has no employee name.
- CSV exports guard against formula injection from cells starting with `=`, `+`, `-`, or `@`.

## Known limitations

- `lastLogin` stores only the most recent sign-in, with no history. Daily active users are
  approximated by counting users whose last sign-in falls within the range.
- Metrics cover users with an employee record at the restaurant. Chat and friendships require both people to belong to the restaurant. Customers without an employee record are excluded from these internal reports.
- Day boundaries use UTC.
- Routes require administrator access. The restaurant comes from the session, and requests for another location are rejected.
- Open `/actividad` directly by URL. It has no menu link and can be linked from the employee panel later.

## Verification

- Unit tests use mocked Prisma (`*.spec.ts`), and an HTTP test starts the real module to check routes, validation, and downloads.
- Raw SQL was checked against PostgreSQL using the migrated schema,
  covering date boundaries, cancellations, restaurant filtering, and CSV protection.
- Prisma client queries (`count`, `groupBy`) are covered only by mocks.

## Reuse

`AnalyticsService.resolveDateRange` validates dates using the sales reporting rules.
`UserActivityModule` registers it as its own provider and leaves `AnalyticsModule` untouched.

## Frontend

The `/actividad` page (`apps/frontend/src/pages/UserActivityPage.tsx`) uses these endpoints for
date, grouping, ranking, and restaurant filters, KPIs, insights in ES/EN/PT,
SVG line, doughnut, and bar charts, and CSV/PDF downloads. It requires no new libraries.
