# HandaTala

HandaTala is a React/Vite canteen ordering app with an Express API, MariaDB persistence, IndexedDB offline order queue, and Xendit invoice payments.

## Local setup

1. Create a MariaDB database and an application database user using credentials managed outside this repository.
2. Run `db/schema.sql` for a new database. For an existing database, apply only migrations not already applied, in numeric order: `001_auth_menu.sql`, `002_stall_admins.sql`, then `003_stall_order_queues.sql`.
3. Copy `.env.example` to `.env` and set the database and Xendit values. Never commit `.env`.
4. Install dependencies with `npm install`.
5. Start the API with `npm run server` and the Vite app with `npm run dev`.

The API creates the `auth_sessions` table on startup and upgrades legacy plaintext password rows to scrypt hashes. Registration and administrator creation require passwords of at least 10 characters.

## Authentication and permissions

The API issues random, opaque session tokens in HttpOnly, SameSite=Lax cookies. Sessions are stored as SHA-256 token hashes and expire after seven days. Customer APIs are scoped to the signed-in customer. The existing `admin` role is the master admin and can manage every stall. A `stall_admin` account is assigned one stall and can manage its menu, inventory, and queue. Stall admins can create kitchen staff accounts for their own stall; the master admin can create staff accounts and reassign staff to any stall. Kitchen staff see only their assigned stall's inventory and order queue, and can update or cancel only that stall's order tickets. Staff inventory remains read-only.

Orders containing food from multiple stalls appear as separate stall tickets in each queue. Stall ticket statuses roll up to a customer-visible order status; the master admin can still manage the overall order.

Master admins create accounts and edit the role or stall assignment of any managed account from **Admin & System**. A stall assignment is required for stall admins and kitchen staff; master admins have access to all stalls. The system prevents demoting the last master admin. Stalls are registered when a master admin adds a menu item for a stall, after which that stall can be assigned to an account.

For production, serve the app and API over HTTPS, set `NODE_ENV=production`, and configure `CLIENT_ORIGINS` for any separate frontend origin. Configure a Xendit invoice callback URL pointing to `/api/payments/xendit/webhook` and set the matching verification token in the environment.

## Xendit order behavior

GCash/Xendit orders reserve stock while payment is pending. A verified Xendit callback makes a paid order visible to the kitchen queue. Failed/expired callbacks cancel the pending order and restore stock. The customer can reopen a pending invoice from order history. Cash and pay-at-stall orders continue to enter the queue immediately.

## Checks

- `npm run lint`
- `npm run build`

HTTPS/TLS, backups, availability, and the SRS concurrency target must be tested in the deployment environment.
