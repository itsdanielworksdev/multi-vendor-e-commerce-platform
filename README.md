# MarketPlace

**A multi-vendor marketplace connecting customers with independent sellers.**

MarketPlace is a full-stack multi-vendor marketplace in active development. Customers can discover products, manage a persistent shopping bag, save delivery addresses, and review order history. Approved sellers can manage listings and inventory, while administrators can review seller applications and manage the marketplace catalog.

> **Current release scope:** product discovery, Supabase authentication, customer profiles, shopping bags, saved addresses, seller product management, category and product administration, and order-history screens are implemented. Authenticated workflows and live-data behavior have not yet been verified end to end. Seller hard-delete is not implemented. Test-mode Paystack server code is present, but checkout remains disabled until USD catalog pricing has an approved NGN policy.

## Contents

- [Features](#features)
- [Technology](#technology)
- [Architecture](#architecture)
- [Database](#database)
- [Security](#security)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Development checks](#development-checks)
- [Deployment notes](#deployment-notes)
- [Roadmap](#roadmap)
- [License](#license)

## Features

### Public marketplace

- Responsive storefront and product discovery.
- Category browsing, text search, and sorting.
- Product detail pages and public pages for approved sellers.
- Public seller catalogs with pagination.

### Customers

- Email and password registration, sign-in, sign-out, and password recovery through Supabase Auth.
- Customer profile editing.
- Persistent, account-scoped shopping bags with stock-aware quantity validation.
- Saved delivery addresses, an address-selection step, and an order-history page.
- Checkout currently stops before payment; it does not place an order while the catalog is USD and an NGN pricing policy has not been approved.

### Sellers

- Seller applications with administrator review.
- Role-protected seller overview with store details, catalog counts, and low-stock visibility.
- Product creation, editing, draft/publish/archive controls, and inventory quantity management. Sellers can confirm an archive action to hide a listing without deleting it; archived products and their historical order references remain in the database. Hard deletion is intentionally not exposed.
- Public seller storefronts for approved sellers with active products.

Image uploads, order fulfillment, and seller analytics are not implemented. Product records currently store an `image_url`; the application does not provide an upload workflow.

### Administrators

- Role-protected admin console.
- View recent profiles and seller applications.
- Change account roles and approve or reject seller applications through permission-checked database functions.

The console can create and hide categories, moderate product visibility and inventory, and review the latest orders. Order fulfillment actions and marketplace analytics are not implemented.

### Payments

Paystack test-mode initialization, server verification, signed webhook handling, payment-attempt persistence, and buyer-scoped payment history are implemented behind an explicit server-side gate. The gate requires a test secret and a separately approved NGN pricing policy; it defaults off. The catalog remains USD, no exchange rate is assumed, the checkout UI stays disabled, and no order or charge is created until that pricing decision is made.

## Technology

| Area | Current implementation |
| --- | --- |
| Application | Next.js 16 App Router, React 19, TypeScript |
| Styling and UI | Tailwind CSS 4, project styles, Base UI, Lucide React |
| Backend | Next.js Server Components, Server Actions, and Route Handlers |
| Database and authentication | Supabase PostgreSQL, Supabase Auth, `@supabase/ssr`, `@supabase/supabase-js` |
| Validation | Zod |
| Authentication rate limiting | Upstash Redis REST and `@upstash/ratelimit` |
| Analytics | Vercel Analytics |
| Package manager | pnpm 12.3.4 (declared in `package.json`) |

The repository does not include Supabase Storage upload code, React Hook Form, or Playwright. Vitest covers catalog validation, slug generation, and Paystack gateway safety helpers.

## Architecture

The application uses the Next.js App Router. Server-rendered pages load marketplace and account data; Server Actions handle authentication, profile changes, seller applications, cart updates, and address creation. Shared Supabase clients live in `lib/supabase/`, while public catalog queries are grouped in `lib/marketplace/catalog.ts`.

Primary route areas:

- `/` — public marketplace
- `/products/[slug]` — product details
- `/stores/[sellerId]` — public seller storefront
- `/auth/*` — registration, sign-in, and password recovery
- `/account` and `/account/orders` — customer profile, seller application status, and order history
- `/cart` and `/checkout` — shopping bag and delivery-address flow; payment is intentionally disabled
- `/seller/dashboard` and `/seller/products` — approved seller overview and catalog inventory
- `/seller/products/new` and `/seller/products/[productId]/edit` — seller product creation and editing
- `/admin` — administrator access, seller review, catalog controls, and recent-order visibility

The database migrations define the data model and enforce access boundaries. Public catalog data is exposed selectively; authenticated customer, seller, and administrator access is additionally restricted by Supabase Row Level Security (RLS) and role checks.

## Database

The SQL migrations in `supabase/migrations/` are the source of truth for the current schema. They define:

- Profiles and seller profiles.
- Categories and products.
- Orders and order items (the customer order-history and admin order-visibility pages are available; new order creation and fulfillment actions are paused).
- Paystack payment attempts and webhook receipts (migration `202611270007_paystack_payment_attempts.sql`; buyers can read only their own attempt status, while server-only routines record outcomes and settle inventory atomically).
- Customer shopping bags and bag items.
- Customer delivery addresses.

Refund processing, reviews, notifications, seller-order records, product-image records, and inventory-movement records are not part of the current migrations.

The repository does not include a catalog seed script. Local Supabase development is configured in `supabase/config.toml`. Bootstrap the first administrator through a trusted database workflow; that administrator can then add categories, and approved sellers can create and publish products through the application.

## Security

- Supabase Auth sessions are read and refreshed through the server-side Supabase client and the application proxy.
- Database tables use RLS policies for user-, seller-, and administrator-scoped access.
- Role changes and seller-application reviews are enforced by database functions that perform their own administrator checks.
- Server Actions validate submitted values and verify the current user and seller/admin role before changing marketplace records.
- Seller listing writes are scoped to the authenticated seller in Server Actions. Migration `202611270005_seller_archive_rls.sql` also limits seller product updates to approved seller accounts; apply it before relying on the stricter database policy.
- Product removal is a confirmed archive operation, not a hard delete, so existing order-item snapshots and product references are preserved.
- Inventory and price inputs are validated on the server; no client-submitted total is used to place an order.
- Authentication rate limits use Upstash; the rate-limit check fails closed when its required configuration is unavailable.
- Do not expose privileged database credentials in browser code or commit secrets. The application uses Supabase's public publishable key for browser requests; payment mutations use a server-only privileged client and database routine. Buyers can read only their own payment attempts, and browser roles cannot write payment outcomes.
- Paystack keys are accepted only in test mode. Webhooks are verified against the raw request bytes with a timestamp freshness check and constant-time HMAC comparison; the legacy signature mode is opt-in and test-only.

## Getting started

### Prerequisites

- Node.js 20.9 or newer.
- pnpm 12.3.4 (or Corepack to activate the version declared by the project).
- A Supabase project.
- An Upstash Redis database with REST API credentials for sign-in, registration, and password-recovery rate limiting.

### Install dependencies

```bash
git clone https://github.com/itsdanielworksdev/multi-vendor-e-commerce-platform.git
cd multi-vendor-e-commerce-platform
corepack enable
pnpm install
```

### Configure Supabase

1. Create a Supabase project.
2. Before applying migration `202611270006_inventory_reservations.sql`, confirm `pg_cron` is available in that environment:

   ```sql
   select name, default_version, installed_version
   from pg_available_extensions
   where name = 'pg_cron';
   ```

   The migration installs the extension and schedules reservation expiry once per minute. Do not use the production project for the local database validation below.
3. In the Supabase SQL Editor, run the migration files once, in filename order:
   - `supabase/migrations/202611270001_marketplace_auth_catalog_and_rls.sql`
   - `supabase/migrations/202611270002_grant_public_admin_check.sql`
   - `supabase/migrations/202611270003_public_catalog_sellers.sql`
   - `supabase/migrations/202611270004_marketplace_cart_addresses.sql`
   - `supabase/migrations/202611270005_seller_archive_rls.sql`
   - `supabase/migrations/202611270006_inventory_reservations.sql`

   Migration `202611270007_paystack_payment_attempts.sql` is code-only for this work and has not been applied to either connected Supabase project. Apply it only after a separate NGN pricing decision and explicit database approval.
4. Configure Supabase Auth for email and password sign-in. Add the local callback `http://localhost:3000/auth/callback` to the allowed redirect URLs, and add the appropriate callback URL for each deployed environment.
5. Create a local `.env.local` file in the repository root and set the variables listed below.

### Set up the first administrator

After creating and confirming an account for the trusted administrator, run the following in the Supabase SQL Editor, replacing the email with that account's email address:

```sql
update public.profiles as p
set role = 'admin', updated_at = now()
from auth.users as u
where p.id = u.id
  and u.email = 'admin@example.com';
```

This is a one-time privileged bootstrap step. Do not expose database-owner or service-role credentials in the application.

### Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

Set these in `.env.local` for local development and in the hosting environment for deployment. Never commit real credentials.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
KV_REST_API_URL=https://your-upstash-database.upstash.io
KV_REST_API_TOKEN=your-upstash-rest-token
# Keep blank while checkout is paused; use only isolated Paystack test credentials.
PAYSTACK_SECRET_KEY=
PAYSTACK_WEBHOOK_SECRET=
PAYSTACK_NGN_PRICING_APPROVED=false
PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE=false
```

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required for Supabase access. Existing projects using the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` are also supported.
- `KV_REST_API_URL` and `KV_REST_API_TOKEN` are required for authentication rate limiting. Sign-in, registration, and password recovery return a temporary-unavailable response if the rate limiter cannot be reached or configured.
- `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` is optional. Set it to `http://localhost:3000/auth/callback` only when you need to override the local email callback URL. Do not leave a localhost override configured in production.
- `VERCEL_URL` is provided by Vercel and is used to construct the deployed authentication callback URL when no override is set.
- `PAYSTACK_SECRET_KEY` must be a server-only `sk_test_…` key. `PAYSTACK_WEBHOOK_SECRET` is the server-only `whsec_…` webhook signing secret. Neither value may use a `NEXT_PUBLIC_` prefix.
- `PAYSTACK_NGN_PRICING_APPROVED` defaults to `false` and must remain false until a separate pricing decision approves NGN catalog pricing or a documented conversion policy. The app rejects live Paystack keys regardless of this flag.
- `PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE` defaults to `false`; enable only for a test account that still sends `x-paystack-signature` rather than the timestamped `Paystack-Signature` header.

When payment processing is explicitly enabled after the pricing decision, the server uses `SUPABASE_SERVICE_ROLE_KEY` (or the server-only `SUPABASE_SECRET_KEY`) for protected payment writes. These credentials must never be added to a `NEXT_PUBLIC_` variable; the payment gate remains off without an approved NGN policy.

## Development checks

Available package scripts:

```bash
pnpm dev
pnpm test
pnpm build
pnpm start
```

TypeScript can be checked with:

```bash
pnpm exec tsc --noEmit
```

`pnpm test` runs the Vitest unit suite. The database-backed reservation/security suite is deliberately separate and requires Docker plus an isolated local Supabase stack; it never uses the project `.env.local` or production credentials. It has not been run in the current sandbox because Docker is unavailable.

### Validate database migrations and inventory reservations locally

Prerequisites: Node.js 20.9 or newer, pnpm, and Docker Desktop (or another running Docker-compatible container runtime). The Supabase CLI is included as a locked development dependency, so you do not need to install it globally. These steps use only the local stack configured by `supabase/config.toml` (API `http://127.0.0.1:54321`, database `127.0.0.1:54322`); none of the commands below target a linked or production project.

1. Open a terminal in the repository folder and start Docker Desktop. Wait until Docker reports that its engine is running.
2. Install the project dependencies and start the local Supabase services:

   ```bash
   pnpm install
   pnpm exec supabase start
   ```

3. Confirm the local database image includes `pg_cron` before applying migrations:

   ```bash
   pnpm exec supabase db query "select name, default_version, installed_version from pg_available_extensions where name = 'pg_cron';"
   ```

   The result must include `pg_cron` with a non-empty `default_version`. `installed_version` can be empty at this point; migration `202611270006_inventory_reservations.sql` installs the extension.

4. Recreate the local database and apply all migrations in filename order. This command permanently clears data in the local Supabase database before rebuilding it; it does not affect remote projects:

   ```bash
   pnpm supabase:local:reset
   ```

5. Create a separate local-only environment file, then seed the five test accounts and product fixtures:

   ```bash
   pnpm supabase:local:env
   pnpm supabase:local:seed
   ```

6. Run the database-backed security and reservation tests:

   ```bash
   pnpm test:local:supabase
   ```

The migration installs `pg_cron`, registers one active `expire-inventory-reservations` job on the `* * * * *` schedule, and fails if its job registration is incorrect. To inspect the local registration manually after reset, run:

```bash
pnpm exec supabase db query "select jobname, schedule, command, username, active from cron.job where jobname = 'expire-inventory-reservations';"
```

The suite checks the 15-minute reservation lifetime, stock exhaustion and concurrent reservations, expiry and stock release, cancellation and repeated cancellation, duplicate payment finalization, payment-attempt buyer isolation, duplicate webhook delivery, failure release, amount mismatch and late-success reconciliation, and Customer/Seller/Admin authorization and RLS boundaries. It verifies protected expiry/payment RPCs reject authenticated users. The helper refuses to run unless its URL is loopback and uses only the local service-role key. `pnpm supabase:local:env` writes `.env.local.supabase` with restricted file permissions; never commit it or reuse its test credentials outside the local stack. When finished, stop local containers with `pnpm exec supabase stop`. The local database reset is destructive to local test data, so save anything in that local database you want to keep before step 4.

For an environment-specific `pg_cron` preflight, run this read-only SQL in that environment before applying the migration:

```sql
select name, default_version, installed_version
from pg_available_extensions
where name = 'pg_cron';

select current_database() as database_name,
       current_setting('cron.database_name', true) as cron_database;

select jobid, jobname, schedule, command, username, active
from cron.job
where jobname = 'expire-inventory-reservations';
```

The first query must return `pg_cron` with a non-null `default_version`; after migration, `installed_version` must be non-null. The second query should show the intended database name; after migration, the last query should show one active `* * * * *` job with the expected expiry command. If `cron.job` does not exist before installation, that is expected; rerun the final query only after `pg_cron` is installed. These are database checks and must be run against a disposable local/test environment—not production for this task.

## Deployment notes

The application is built with Next.js and is suitable for deployment to Vercel with Supabase as its database and authentication provider. A production deployment requires:

- Applying the database migrations to the intended Supabase project.
- Configuring the Supabase and Upstash environment variables in the deployment environment.
- Adding the deployed `/auth/callback` URL to Supabase Auth's allowed redirect URLs.
- Provisioning the first administrator through a trusted database workflow.
- Adding categories and active products through a trusted database workflow.

A Ready Vercel Production deployment exists at [multi-vendor-e-commerce-platform-itsdanielworksdev1.vercel.app](https://multi-vendor-e-commerce-platform-itsdanielworksdev1.vercel.app). It currently follows `main`; draft PR #3 is not merged, so its changes are not in that production deployment. After the PR is approved and merged, Vercel must finish a new production deployment before those changes are live. Payment processing and order placement remain disabled. Authenticated production workflows and environment readiness have not been verified.

## Roadmap

Status reflects the code currently present in the repository. A checked stage is limited to the scope named; it does not imply that later-stage functionality is complete.

- [x] **Stage 1 — Project foundation and storefront design**
- [x] **Stage 2 — Supabase database, authentication, and authorization**
- [x] **Stage 3 — Product browsing, search, and filtering**
- [ ] **Stage 4 — Cart, addresses, and checkout** — Persistent cart, saved addresses, and order-history pages are available; the connected live database currently has no orders, so real-record history has not been verified. Order placement remains paused until the USD-to-NGN pricing policy is approved and the local database suite passes.
- [x] **Stage 5 — Seller registration and dashboard** — Seller applications, reviews, seller workspace, and catalog management are implemented; authenticated use has not been end-to-end tested.
- [ ] **Stage 6 — Product management and inventory** — Sellers can create, edit, publish, archive, and update listing stock. Archiving is reversible and preserves order history; hard deletion is intentionally unavailable. Migration `202611270006_inventory_reservations.sql` and local Supabase tests implement time-limited reservations and guarded atomic stock updates; the database-backed suite has not yet been run.
- [ ] **Stage 7 — Paystack payment integration** — Test-mode server routes, signature verification, attempt storage, and settlement routines are in place but gated off. USD-to-NGN pricing remains unresolved; checkout does not place orders or charge customers.
- [x] **Stage 8 — Full admin dashboard** — Role and seller review, category controls, product moderation, inventory management, and recent-order visibility are implemented; authenticated admin workflows are not yet verified. Fulfillment actions remain pending checkout.
- [ ] **Stage 9 — Automated testing and security review** — `pnpm test` (19 tests), `pnpm exec tsc --noEmit`, and the disabled-checkout browser/API guard pass at this revision. Local Supabase payment/reservation tests are present but could not be run in the current sandbox because Docker is unavailable; authenticated workflows, live order history, reservation concurrency/expiry, and deployed database behavior therefore remain unverified. No isolated staging project or test accounts were created, and no existing Supabase project was modified. The connected database had zero profiles, sellers, categories, products, orders, and order items when checked on 2026-11-27.
- [ ] **Stage 10 — Production deployment and portfolio documentation** — A Vercel Production deployment is Ready and follows `main`, but draft PR #3 is not merged and its changes are not live in production. Payment integration and production workflow validation remain pending.

Remaining work includes approving an NGN pricing policy, running the local Supabase reservation/payment suite, isolated staging and representative test accounts, authenticated customer/seller/admin browser tests, cross-seller isolation checks, order-history verification against seeded staging records, product-image uploads, order placement and fulfillment, Paystack settlement acceptance checks under the approved NGN pricing policy, seller analytics, live-database security verification, and confirming the merged revision's production deployment. Do not use either existing Supabase project as staging without explicit approval.

## License

No `LICENSE` file is currently included. Choose and add a license before distributing the project as open source; until then, do not assume the code is licensed for reuse.
