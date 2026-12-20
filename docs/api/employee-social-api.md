# Employee profiles and friendships

The **Team and friends** section at `/empleados` is available in connected mode for administrators, front-of-house staff, and kitchen staff. Users can view their own profile and coworkers' profiles, send, accept, decline, or cancel requests, list friends, and remove friendships. A coworker's profile opens their existing chat, and the chat links back to the recipient's profile. Friendship is optional for chat and grants no staff permissions.

## Scope and data

- Requires an active staff session and an active restaurant, following the panel and chat access policy. Customers and unrecognized roles cannot access it.
- Shows only active coworkers in the same restaurant with a recognized staff role. Deactivation or transfer prevents new interactions and hides the profile from lists.
- Social profiles expose only `userId`, `employeeId`, `name`, `position`, and `role`, including for administrators. Email, phone, credentials, and private employment details are excluded. Existing administrative operations retain their permissions.
- Friendships use **user IDs**. The sender comes from the session.
- Reuses `Friendship` and its existing statuses. There are no schema changes or migrations, and tests use a separate disposable database.
- Stores both users, request status, and date. Friends cannot see each other's friend lists. Removing or cancelling deletes the relation, while declining preserves the status until a new request.

## Routes

All routes use the `/api/employee-social` prefix, require a cookie, and return `Cache-Control: no-store`. Writes validate the browser origin. These routes require no body.

| Method | Route | Result |
| ------ | ------------------------- | ------------------------------------------------------------ |
| GET | `/directory` | Team profiles and their relationship to the current user |
| GET | `/profiles/:userId` | Basic profile for the current user or a coworker |
| GET | `/friends` | The current user's `friends`, `incoming`, and `outgoing` lists |
| POST | `/friends/:userId` | Creates a pending request (201) |
| PATCH | `/friends/:userId/accept` | Accepts an incoming request (200) |
| PATCH | `/friends/:userId/reject` | Declines an incoming request (200) |
| DELETE | `/friends/:userId` | Removes the friendship or cancels the request between the two users (204) |

The directory includes `relationship`: `self`, `none`, `incoming`, `outgoing`, or `friends`. Friend lists include only coworkers the user can currently access. The directory refreshes every 15 seconds while visible and on **Refresh**. New requests generate a notification.

Self-requests and invalid IDs return 400, inaccessible coworkers return 404, duplicates in either direction return 409, and responding to a request the user did not receive returns 403. A PostgreSQL transaction lock on the user pair ordered by ID prevents concurrent A→B/B→A duplicates. Users can send a new request after a decline.

## Validation

Run `bash scripts/validate-employee-social.sh` with Node >=22.12, Docker, and OpenSSL. It creates a temporary database and checks permissions, privacy, concurrent friend operations, persistence, and HTTPS/WebSocket chat.

## Employee enrollment by email

In **Employees → Give employee access**, find the exact email of an account registered with a password or Google. The account must be active, have the public role, and have no employee record. If the email is unverified, confirm the account owner's identity before granting access. Enter the first name, last name, position, and front-of-house or kitchen access. The restaurant comes from the administrator's session, and employee creation and role assignment are atomic. The employee must then reload the page. This form creates no accounts or passwords. Administrator access is assigned later under Accounts and permissions.

`POST /api/employee-social/accounts/find` accepts `{email}` and returns an eligible account's email and verification status (`emailVerified`). `POST /api/employee-social/accounts/enroll` accepts `{email,firstName,lastName,positionId,role}`, where role is `staff` or `kitchen`. Both require an administrator, a cookie, and a valid origin. Saving rechecks eligibility and blocks concurrent enrollments for the same user. Ineligible accounts return 404, and invalid input returns 400.

## Private self-profile

`GET /api/employee-social/me` returns the authenticated staff member's first and last names, phone, dates, email, position, role, restaurant, and language. Only the account owner can retrieve their contact details and dates here. `PATCH` requires `firstName` and `lastName` and accepts optional `phone`. Omit `phone` to keep it or send `""` to clear it. The server takes the user and employee from the session and rejects IDs, roles, positions, and other fields. The staff member, account, and restaurant must be active. My profile displays the owner's email and avatar, lets them edit their names, and refreshes the session after saving.

Employee administration is under **Employees**. Selecting a person opens their employment details, status, and permissions. Employee deactivation and account blocking are separate actions. This change contains no new migrations or image uploads.

## Presence and avatar

The staff session sends `POST /api/employee-social/me/presence` every 25 seconds while the app is visible. It marks only the authenticated session. Presence expires after 75 seconds of inactivity or when that session ends. Multiple sessions count independently. The directory and lists expose `online` only to accepted friends at the same restaurant. They expose no timestamps or other session information.

The directory and self-profile use a locally generated initials avatar. Edit your own profile at `/cuenta`, also accessible through **Team and friends**.

## Profile photo

`POST /api/employee-social/me/avatar` accepts an upload in the multipart `file` field. PNG, JPEG, GIF, and WebP files up to 10 MB are accepted. `DELETE /api/employee-social/me/avatar` restores the initials avatar. Both return `{ avatarUrl }`, which is also included in the self-profile and directory.

Only the account owner can update the photo, and only active staff at the same restaurant can see it. Images are stored under `uploads/avatars` in the uploads volume. Changing or removing the photo deletes the old one and records a profile change notification.
