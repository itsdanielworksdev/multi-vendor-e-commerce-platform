# MarketPlace

**A multi-vendor marketplace connecting customers with independent sellers.**

MarketPlace is a full-stack multi-vendor marketplace in active development. Customers can discover products, manage a persistent shopping bag, save delivery addresses, and review order history. Approved sellers can manage listings and inventory, while administrators can review seller applications and manage the marketplace catalog.

> **Current release scope:** product discovery, Supabase authentication, customer profiles, shopping bags, saved addresses, seller product management, category and product administration, and a payment-free local demo fulfillment flow are implemented. NGN is the approved currency for new listings; existing USD products and historical order snapshots are preserved. Checkout remains disabled. Demo delivery updates are isolated from payment state and are never presented as paid orders.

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
- Category browsing, text search, currency-aware price range, in-stock filtering, and sorting.
- Product detail pages and public pages for approved sellers.
- Public seller catalogs with pagination.

### Recruiter preview demo

- Set `MARKETPLACE_DEMO_MODE=true` only in local development or a Vercel Preview environment to use the fictional static catalog. The demo consists of local image assets, NGN product fixtures, fictional storefronts, and sample customer/seller order journeys; it does not query or seed Supabase.
- Production is fail-closed: `VERCEL_ENV=production` always disables demo mode, and `NODE_ENV=production` without an explicit non-production Vercel environment also disables it.
- `/demo/orders` demonstrates sample customer timelines and seller fulfillment. Its buttons update in-memory browser state only; they do not call Server Actions, write orders, alter inventory, or process payment. This is separate from the authenticated `/seller/orders` workflow used with local Supabase fixtures.
- Demo products cannot be added to the real cart. Checkout and payment processing remain disabled.

### Customers

- Email and password registration, sign-in, sign-out, and password recovery through Supabase Auth.
- Customer profile editing.
- Persistent, account-scoped shopping bags with stock-aware quantity validation.
- Saved delivery addresses, an address-selection step, and an order-history page.
- Checkout remains disabled pending local database migration and security validation. USD listings are never silently converted or relabeled; NGN checkout rejects USD and mixed-currency carts.

### Sellers

- Seller applications with administrator review.
- Role-protected seller overview with store details, catalog counts, and low-stock visibility.
- Product creation, editing, draft/publish/archive controls, and inventory quantity management. Sellers can confirm an archive action to hide a listing without deleting it; archived products and their historical order references remain in the database. Hard deletion is intentionally not exposed.
- Public seller storefronts for approved sellers with active products.
- Seller-scoped queue for local demo order items, with forward-only processing → shipped → delivered updates and required demo carrier/reference details.

Real-order fulfillment, shipping-provider integrations, image uploads, and seller analytics remain out of scope. Product records currently store an `image_url`; the application does not provide an upload workflow.

### Administrators

- Role-protected admin console.
- View recent profiles and seller applications.
- Change account roles and approve or reject seller applications through permission-checked database functions.

The console can create and hide categories, moderate product visibility and inventory, and review recent orders alongside demo fulfillment states and tracking references. Admin order oversight is read-only; marketplace analytics are not implemented.

### Payments

Paystack test-mode initialization, server verification, signed webhook handling, payment-attempt persistence, and buyer-scoped payment history are implemented behind an explicit server-side gate. NGN-only pricing is approved for new listings, while existing USD records remain unchanged and cannot enter NGN checkout. The gate defaults off until the local database migrations and security tests are validated; no live payments or seller payouts are enabled.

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

The repository does not include Supabase Storage upload code or React Hook Form. Vitest covers catalog validation, slug generation, demo isolation, and Paystack gateway safety helpers. Playwright browser tests cover storefront navigation, catalog filtering, empty states, sign-up form validation, and narrow mobile overflow using a mock Supabase service.

## Architecture

The application uses the Next.js App Router. Server-rendered pages load marketplace and account data; Server Actions handle authentication, profile changes, seller applications, cart updates, and address creation. Shared Supabase clients live in `lib/supabase/`, while public catalog queries are grouped in `lib/marketplace/catalog.ts`.

Primary route areas:

- `/` — public marketplace
- `/products/[slug]` — product details
- `/stores/[sellerId]` — public seller storefront (demo slugs resolve only to static fixtures while demo mode is enabled)
- `/demo/orders` — static, non-persistent customer and seller fulfillment walkthrough (demo mode only)
- `/auth/*` — registration, sign-in, and password recovery
- `/account` and `/account/orders` — customer profile, seller application status, and order history
- `/cart` and `/checkout` — shopping bag and delivery-address flow; payment is intentionally disabled
- `/seller/dashboard`, `/seller/orders`, and `/seller/products` — authenticated seller overview, Supabase-backed local fixture queue, and catalog inventory
- `/seller/products/new` and `/seller/products/[productId]/edit` — seller product creation and editing
- `/admin` — administrator access, seller review, catalog controls, and recent-order visibility

The database migrations define the data model and enforce access boundaries. Public catalog data is exposed selectively; authenticated customer, seller, and administrator access is additionally restricted by Supabase Row Level Security (RLS) and role checks.

## Database

The SQL migrations in `supabase/migrations/` are the source of truth for the current schema. They define:

- Profiles and seller profiles.
- Categories and products.
- Orders and order items (migration `202611270011_demo_order_fulfillment.sql` adds a separate demo marker, item-level fulfillment timeline, tracking fields, seller-scoped RPCs, and update restrictions; it never changes payment state or enables checkout).
- Paystack payment attempts and webhook receipts (migration `202611270007_paystack_payment_attempts.sql`; buyers can read only their own attempt status, while server-only routines record outcomes and settle inventory atomically).
- NGN defaults for new listings, immutable product currency, and order-item/order total currency snapshots (migration `202611270008_ngn_pricing_snapshots.sql`); existing USD product prices are not converted or relabeled.
- Customer shopping bags and bag items.
- Customer delivery addresses.

Refund processing, reviews, notifications, seller-order records, product-image records, and inventory-movement records are not part of the current migrations.

The local-only seed script provisions disposable test accounts, product fixtures, one cancelled history-only order, and one explicitly labeled unpaid demo fulfillment order shared across two sellers; it is not a production catalog bootstrap. Local Supabase development is configured in `supabase/config.toml`. Bootstrap the first administrator in a hosted environment only through a separately reviewed trusted database workflow; approved sellers can then create and publish products through the application.

## Security

- Supabase Auth sessions are read and refreshed through the server-side Supabase client and the application proxy.
- Database tables use RLS policies for user-, seller-, and administrator-scoped access.
- Role changes and seller-application reviews are enforced by database functions that perform their own administrator checks.
- Server Actions validate submitted values and verify the current user and seller/admin role before changing marketplace records. Fulfillment updates use a narrowly scoped database function that verifies approved seller ownership, demo-order status, required tracking, and forward-only transitions; direct authenticated order-item updates are revoked.
- Seller listing writes are scoped to the authenticated seller in Server Actions. Migration `202611270005_seller_archive_rls.sql` also limits seller product updates to approved seller accounts; apply it before relying on the stricter database policy.
- Product removal is a confirmed archive operation, not a hard delete, so existing order-item snapshots and product references are preserved.
- Inventory and price inputs are validated on the server; no client-submitted total is used to place an order.
- Authentication rate limits use Upstash and fail closed if unavailable. The explicit local Supabase wrapper clears Upstash and Paystack credentials, disables payment approval, and bypasses rate limiting only when its test-mode flag is set, `NODE_ENV` is not production, and the configured Supabase URL is loopback; this keeps local browser auth tests off hosted services.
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

Use the isolated local Supabase workflow in [local database validation](#validate-database-migrations-and-inventory-reservations) for development and tests. It uses only the Docker-backed local stack and a separate ignored `.env.local.supabase` file. Do not link this workflow to a hosted project, paste hosted credentials into the local test environment, or run migrations through a hosted SQL editor. `supabase db reset` rebuilds the local database from every migration in filename order, including the payment and NGN currency migrations; it does not target either existing hosted project.

### Local test accounts

The local-only seed command provisions a Customer, a second Customer with a pending seller application, two approved Sellers with store profiles, and an Admin. It also seeds three categories, six products (including draft, active, legacy USD, varied NGN prices, and varied stock), two Customer delivery addresses, a cart, one cancelled history-only order, and one clearly labeled pending-payment demo order with two seller-owned items in processing. The cancelled order is history-only; it does not represent a successful payment or fulfill inventory. The script prints every local account email, role, and shared password. All records and credentials are disposable local fixtures; never create or promote an administrator in either hosted project as part of local validation.

### Authenticated workflow test plan

Run the workflow manually against the app using only the local stack and the credentials printed by the seed script. Begin with the seeded Customer, Seller, and Admin accounts; use a separate disposable address for the registration flow if desired. Verify observed behavior rather than treating this checklist as evidence that it already passed.

**Customer**
- Register a new local-only user, then sign out and sign in again; confirm a new customer profile is created without elevated role access.
- Browse the active catalog; search by product name and filter by category, price, and availability. Confirm draft products are not visible.
- Open a product detail page and confirm its seller, price, currency, and available stock are consistent with the catalog.
- Add and remove products in the cart, update quantities, and confirm stock limits. Do not continue into a payment or checkout flow: checkout remains disabled.
- View both seeded addresses, add/edit/remove an address, and verify the default address behavior.
- View account order history. The cancelled legacy fixture stays history-only; the separate local demo order shows a pending payment state plus seller-reported delivery progress. Verify another customer cannot view either order.

**Seller**
- Sign in as each approved Seller and view the seller dashboard; verify each can see only their own products and seller order items.
- Create a local NGN product, edit its details, archive it, and restore it; verify product ownership and that customers cannot see drafts/archived listings.
- Change inventory and confirm the saved count and availability update. Do not change currency on an existing listing.
- Open `/seller/orders` and confirm each Seller sees only its own line item from the local demo order. Add a demo carrier and reference, mark the item shipped, then delivered; check that the Customer timeline updates and payment remains pending. The workflow cannot mark an order paid and does not represent actual carrier events.

**Admin**
- Sign in and view the admin dashboard; confirm both customer and seller records are visible.
- Create/edit/deactivate a category, then restore the fixture category after testing.
- Review the pending seller application and verify approval changes its profile role/status; use the pending test account for this, not a hosted record.
- Review product drafts and active products, make a moderation change, and restore fixture values afterward.
- Review recent orders in the admin console and confirm the demo marker, per-item fulfillment status, and tracking reference are visible. Do not invent commission/payout values or treat either sample order as paid.

### Local demo reset and seed commands

From the repository root, with Docker running, use these exact commands:

```bash
pnpm install
pnpm exec supabase start
pnpm supabase:local:reset
pnpm supabase:local:env
pnpm supabase:local:seed
pnpm dev:local:supabase
```

Open `http://localhost:3000` for the app. In a second terminal, run `pnpm test:local:supabase` for the local database/RLS and inventory/payment-boundary suite. `pnpm supabase:local:reset` destroys and recreates only the local database; run the seed again afterward. `pnpm supabase:local:seed` is safe to rerun against the migrated local stack and upserts deterministic fixtures. Stop local containers with `pnpm exec supabase stop` when finished. The local environment wrapper refuses non-loopback Supabase URLs, clears Paystack credentials, and keeps checkout/payment approval disabled.

The customer/seller/admin authentication and RLS workflows, including product CRUD/archive, address ownership, role changes, and order visibility, can only be verified after the Docker-backed local Supabase migrations and database suite have run. Browser workflow completion also requires manually testing the checklist against that local app. The current sandbox has not run those Docker-dependent checks; no authenticated end-to-end workflow is claimed as passed.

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

To preview the fictional static marketplace without Supabase seed data, set `MARKETPLACE_DEMO_MODE=true` in local `.env.local` or a Vercel Preview environment only. Never set it for Production; production environments ignore the flag and use the real Supabase catalog path. The separate `/demo/orders` fulfillment buttons only change temporary browser state.

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required for Supabase access. Existing projects using the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` are also supported.
- `KV_REST_API_URL` and `KV_REST_API_TOKEN` are required for authentication rate limiting. Sign-in, registration, and password recovery return a temporary-unavailable response if the rate limiter cannot be reached or configured.
- `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` is optional. Set it to `http://localhost:3000/auth/callback` only when you need to override the local email callback URL. Do not leave a localhost override configured in production.
- `VERCEL_URL` is provided by Vercel and is used to construct the deployed authentication callback URL when no override is set.
- `PAYSTACK_SECRET_KEY` must be a server-only `sk_test_…` key. `PAYSTACK_WEBHOOK_SECRET` is the server-only `whsec_…` webhook signing secret. Neither value may use a `NEXT_PUBLIC_` prefix.
- `PAYSTACK_NGN_PRICING_APPROVED` defaults to `false` and must remain false until local migrations and security tests have been reviewed and test-mode checkout is explicitly approved. NGN is the currency for new listings; existing USD products and historical USD orders remain unchanged. The app rejects live Paystack keys regardless of this flag.
- `PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE` defaults to `false`; enable only for a test account that still sends `x-paystack-signature` rather than the timestamped `Paystack-Signature` header.

If test-mode payment processing is explicitly enabled after local validation, the server uses `SUPABASE_SERVICE_ROLE_KEY` (or the server-only `SUPABASE_SECRET_KEY`) for protected payment writes. These credentials must never be added to a `NEXT_PUBLIC_` variable. This gate does not enable live payments, and it should remain off unless test checkout is specifically authorized.

## Development checks

Available package scripts:

```bash
pnpm dev
pnpm test
pnpm test:e2e
pnpm build
pnpm start
```

TypeScript can be checked with:

```bash
pnpm exec tsc --noEmit
```

`pnpm test` runs the Vitest unit suite. `pnpm test:e2e` runs the Playwright storefront smoke tests against an isolated mock Supabase service and requires the Playwright Chromium browser to be installed. The database-backed reservation/security suite is deliberately separate and requires Docker plus an isolated local Supabase stack; it never uses the project `.env.local` or production credentials. It has not been run in the current sandbox because Docker is unavailable.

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

The suite checks NGN defaults for new listings, rejection of USD listing creation and implicit relabelling, historical USD order/item snapshots and immutability of their currency, amounts, and quantities; it also checks the 15-minute reservation lifetime, stock exhaustion and concurrent reservations, expiry and stock release, cancellation and repeated cancellation, duplicate payment finalization, payment-attempt buyer isolation, duplicate webhook delivery, failure release, amount mismatch, late-success reconciliation, and reversed-payment reconciliation, plus Customer/Seller/Admin authorization and RLS boundaries. It verifies protected expiry/payment RPCs reject authenticated users. The helper refuses to run unless its URL is loopback and uses only the local service-role key. `pnpm supabase:local:env` writes `.env.local.supabase` with restricted file permissions; never commit it or reuse its test credentials outside the local stack. When finished, stop local containers with `pnpm exec supabase stop`. The local database reset is destructive to local test data, so save anything in that local database you want to keep before step 4.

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

See the detailed [production release runbook](./PRODUCTION_RELEASE_RUNBOOK.md) for deployment, migration/backup, first-admin, rollback, environment, payment activation, and incident checklists.

The application is built with Next.js and is suitable for deployment to Vercel with Supabase as its database and authentication provider. A production deployment requires:

- Applying the database migrations to the intended Supabase project.
- Configuring the Supabase and Upstash environment variables in the deployment environment.
- Adding the deployed `/auth/callback` URL to Supabase Auth's allowed redirect URLs.
- Provisioning the first administrator through a trusted database workflow.
- Adding categories and active products through a trusted database workflow.

A Vercel Production deployment is referenced in the project history, but deployment settings and live behavior were not inspected for this readiness review. Draft PR #3 remains unmerged; this branch is not live in production. Payment processing and order placement remain gated off. Authenticated production workflows, production environment values, and deployed behavior are unverified.

### Production deployment checklist

This checklist records prerequisites; it is not a production-readiness certification. Do not deploy or modify hosted services as part of the current review.

**Vercel project and build**
- Confirm the Vercel project is connected to the intended repository, team, root directory, and approved production branch. No `vercel.json` is present; the project uses Next.js defaults plus `next.config.mjs` response headers.
- Use a supported Node.js version (20.9 or later) and the repository's pinned pnpm version. Confirm the Vercel build uses `pnpm build` and the deployment output is successful before promoting it.
- The release-blocker review updated the development-only `shadcn` CLI from 4.19.0 to 4.23.1 within the existing 4.x major. The post-update full `pnpm audit` and `pnpm audit --prod` both report no known advisories. The pre-update 29 findings were all in the shadcn CLI dependency graph; see the release runbook for test boundaries and current release gates.
- The app sends `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, HSTS, and a restrictive `Permissions-Policy` from `next.config.mjs`. Authentication callback destinations are restricted to same-origin absolute paths, and the privileged Supabase client is marked `server-only`. No CSP is configured: defer it until a report-only policy can be tested against Next.js hydration, Supabase, images, and Vercel Analytics without breaking the deployed app. Do not use a meta CSP or enable an untested enforcing policy.

**Vercel environment variables**
- Required for the storefront and Supabase Auth: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` is supported).
- Required for sign-in, registration, and password recovery: `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Auth fails closed when the rate limiter is missing or unavailable.
- Vercel supplies `VERCEL_URL`; production confirmation links now prefer `VERCEL_PROJECT_PRODUCTION_URL` when available, while Preview links use that deployment's `VERCEL_URL`. Check that each generated `/auth/callback` URL is in the correct Supabase redirect allow-list.
- Never put service-role, secret, JWT, database, or payment credentials in `NEXT_PUBLIC_*` variables. No production values were read or changed in this review.
- Keep `PAYSTACK_NGN_PRICING_APPROVED` unset or `false`, and `PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE` unset or `false`. A separate code-level `PAYMENTS_RELEASED = false` lock in `lib/payments/paystack.ts` currently keeps checkout disabled even if environment flags are accidentally set; do not remove it before database validation and payment-policy approval. If later approved for test-mode, the server-only names are `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`), with `SUPABASE_URL` optional when the public Supabase URL is set. None may be exposed through `NEXT_PUBLIC_*`. The code rejects live `sk_live_` keys.

**Supabase production project**
- Verify the project URL and publishable/anon key belong to the intended production project, not a local or preview environment. The production project was not inspected or modified.
- Before any future migration, run the complete local migration/reset and database suite, review the migration diff and `pg_cron` availability, then use an explicitly approved release procedure for the intended project. Do not use the production SQL editor as a substitute for local validation.
- Set the Supabase Auth Site URL to the canonical production origin. Allow the exact production callback `https://<VERCEL_PROJECT_PRODUCTION_URL>/auth/callback`; add only the specific preview callback URLs needed for testing. Keep `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` unset in production.
- Before public account creation, confirm email confirmation, SMTP delivery, password policy, and recovery redirects in Supabase Auth. Provision the first administrator only through an approved, auditable database workflow; never through public sign-up.

**Storage and operational monitoring**
- The application does not currently upload files or call Supabase Storage. Product `image_url` exists in the schema, but there is no bucket, upload UI, or storage policy in this repository; product views use bundled images or a placeholder. No production bucket is required for the current app. If uploads are introduced later, define ownership, access, validation, size/type limits, and RLS policies before creating a bucket.
- Application failures are logged with safe error codes using `console.error`; no Sentry/exception-monitoring integration or application-specific health endpoint is configured. Plan to monitor Vercel function logs and Supabase Auth/database health without logging credentials or personal data.

**Payment and order launch gates**
- Keep the checkout UI and payment routes disabled. Do not set the NGN approval flag or configure Paystack keys until Docker-backed migrations, RLS, reservation/payment tests, and authenticated workflow checks pass, and payment/refund/reconciliation policies are explicitly approved.
- New seller listings are NGN; legacy USD products and mixed-currency carts are not payable. Shipping/tax calculations, seller commissions/payouts, refunds, disputes/chargebacks, and operational reconciliation are not launch-ready. Paystack webhooks currently handle only `charge.success` and `charge.failed`; this is not full dispute/refund coverage.
- After those gates are met, separately verify test-mode initialization, signature verification, provider reconciliation, idempotent settlement, expiry/late-success handling, and webhook delivery before considering any live-mode work. Live payments are explicitly out of scope here.

**Release sequence (future, after approval)**
1. Run `pnpm test`, `pnpm exec tsc --noEmit`, and `pnpm build`; on a Docker-capable machine run the documented local Supabase reset, seed, security suite, and authenticated customer/seller/admin workflows.
2. Review all migrations and configuration changes, verify the approved Supabase project and backup/rollback plan, then apply migrations only through the authorized release procedure.
3. Configure the Vercel variables and Supabase Auth URLs above, establish the initial admin and catalog through trusted workflows, and deploy only after code review/merge approval.
4. Smoke-test public catalog, sign-in/recovery, customer isolation, seller ownership, admin restrictions, error handling, and logs on the approved environment. Keep order placement and payments disabled until their separate approval.

## Roadmap

Status reflects the code currently present in the repository. A checked stage is limited to the scope named; it does not imply that later-stage functionality is complete.

- [x] **Stage 1 — Project foundation and storefront design**
- [x] **Stage 2 — Supabase database, authentication, and authorization**
- [x] **Stage 3 — Product browsing, search, and filtering**
- [ ] **Stage 4 — Cart, addresses, and checkout** — Persistent cart, saved addresses, currency-aware totals, and order-history pages are available. Checkout remains disabled until local migrations and the local database suite pass; USD and mixed-currency carts cannot enter NGN payment.
- [x] **Stage 5 — Seller registration and dashboard** — Seller applications, reviews, seller workspace, and catalog management are implemented; authenticated use has not been end-to-end tested.
- [ ] **Stage 6 — Product management and inventory** — Sellers can create, edit, publish, archive, and update listing stock. Archiving is reversible and preserves order history; hard deletion is intentionally unavailable. Migration `202611270006_inventory_reservations.sql` and local Supabase tests implement time-limited reservations and guarded atomic stock updates; the database-backed suite has not yet been run.
- [ ] **Stage 7 — Paystack payment integration** — Test-mode server routes, signature verification, attempt storage, and settlement routines are in place but gated off pending local database validation. NGN pricing is implemented for new listings; existing USD records remain unchanged and checkout does not place orders or charge customers.
- [x] **Stage 8 — Full admin dashboard** — Role and seller review, category controls, product moderation, inventory management, recent-order visibility, and read-only local demo fulfillment oversight are implemented; authenticated admin workflows are not yet verified. Demo fulfillment never changes payment state.
- [ ] **Stage 9 — Automated testing and security review** — The unit suite and TypeScript check pass. Local Supabase payment/reservation and Customer/Seller/Admin RLS tests are prepared, but could not be run in this sandbox because Docker is unavailable; reservation concurrency/expiry and database-backed authorization remain unverified. Seed fixtures and a separate local app environment are prepared. No hosted project was modified, no staging project was created, and no charges were incurred.
- [ ] **Stage 10 — Production deployment and portfolio documentation** — A Vercel Production deployment is Ready and follows `main`, but draft PR #3 is not merged and its changes are not live in production. Payment integration and production workflow validation remain pending.

Remaining work includes running the local Supabase reservation/payment/fulfillment and Customer/Seller/Admin RLS suite on a machine with Docker, reviewing the read-only existing-product currency audit before any controlled repricing/import, authenticated browser workflows, product-image uploads, real shipping-provider integrations, seller analytics, and confirming the merged revision's production deployment. Seller commissions and payouts remain undefined and unavailable. Do not use either existing Supabase project as staging or apply hosted migrations without explicit approval.

## License

No `LICENSE` file is currently included. Choose and add a license before distributing the project as open source; until then, do not assume the code is licensed for reuse.
