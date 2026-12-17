# Account and permission management

Administrators manage employee accounts for their restaurant under **Employees**. To enroll someone, find their registered account by email under **Give employee access** and assign front-of-house or kitchen access. Password and Google accounts are supported. If the email is unverified, confirm that it belongs to the person before granting access. The employee record cannot change the sign-in email.

## Operations

- **Change role**: assign Administrator, Front of house, or Kitchen to an active account with an active employee record. Revokes the affected account's sessions.
- **Transfer my administrator access**: promotes another active employee at the same restaurant and moves the sender to Front of house in one transaction. Revokes both users' sessions.
- **Block account**: prevents authenticated access and revokes sessions while retaining data. After unblocking, the user must sign in again.
- **Deactivate employee**: prevents access to the internal panel while leaving public access available.
- **Deactivate account**: reversible soft deletion that blocks the account, deactivates the employee, and preserves history and identity.
- **Restore account**: reverses soft deletion and assigns Front of house. Reactivation and granting administrator access are separate operations.

The last active administrator cannot be demoted, blocked, soft-deleted, or moved to another position. A transfer ensures a replacement first. Writes run serially per restaurant and recheck administrator access within the transaction. The server enforces these restrictions.

## API

Routes under `/api/managed-users` require administrator access, restrict targets to the current restaurant, and return `Cache-Control: no-store`. Writes validate origin and body. A target from another restaurant returns 404. Leaving a restaurant without an administrator returns 409.

| Method | Route | Action |
| ------ | ------------------------------ | --------------------------------------------- |
| GET | `/` and `/:id` | List and details |
| PATCH | `/:id` | First name, last name, and supported employment details |
| PATCH  | `/:id/role`                    | `{role: admin\|staff\|kitchen}`               |
| POST   | `/transfer`                    | `{targetUserId}`                              |
| POST | `/:id/block` and `/:id/activate` | Block and unblock |
| DELETE | `/:id` | Soft delete |
| POST | `/:id/restore` | Restore with the minimum staff role |

Migration `20261116160000_add_user_soft_delete` adds `users.deleted_at`. Soft-deleted accounts reserve their emails and identities. Permanent deletion and anonymization are unavailable. Validate PostgreSQL, HTTPS, and WebSocket with `bash scripts/validate-employee-social.sh`.
