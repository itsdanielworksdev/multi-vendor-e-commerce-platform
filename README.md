# MarketPlace

**A multi-vendor marketplace connecting customers with independent sellers.**

MarketPlace is a full-stack e-commerce application in active development. Customers can discover products, manage a persistent shopping bag, and save delivery addresses. Sellers can apply to join the marketplace, and administrators can review applications and manage account roles.

> **Current release scope:** product discovery, Supabase authentication, customer profiles, shopping bags, saved addresses, seller applications, and an admin access console are implemented. Product editing, order placement, and payment processing are not yet available.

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
- Saved delivery addresses and an address-selection step in checkout.
- Checkout currently stops before payment; it does not place an order.

### Sellers

- Seller applications with administrator review.
- Role-protected seller overview with store details and a summary of existing products and inventory.
- Public seller storefronts for approved sellers with active products.

Product creation and editing, image uploads, inventory management, order fulfillment, and seller analytics are not implemented yet. Product records currently store an `image_url`; the application does not provide an upload workflow.

### Administrators

- Role-protected admin console.
- View recent profiles and seller applications.
- Change account roles and approve or reject seller applications through permission-checked database functions.

The console does not yet provide full product, category, order, or marketplace analytics management.

### Payments

Paystack and other payment providers are not integrated. The checkout payment step is intentionally disabled, and no order is placed.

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

The repository does not currently include Paystack, Supabase Storage upload code, React Hook Form, Vitest, or Playwright.

## Architecture

The application uses the Next.js App Router. Server-rendered pages load marketplace and account data; Server Actions handle authentication, profile changes, seller applications, cart updates, and address creation. Shared Supabase clients live in `lib/supabase/`, while public catalog queries are grouped in `lib/marketplace/catalog.ts`.

Primary route areas:

- `/` — public marketplace
- `/products/[slug]` — product details
- `/stores/[sellerId]` — public seller storefront
- `/auth/*` — registration, sign-in, and password recovery
- `/account` — customer profile and seller application status
- `/cart` and `/checkout` — shopping bag and delivery-address flow
- `/seller/dashboard` — approved seller overview
- `/admin` — administrator access and seller-review console

The database migrations define the data model and enforce access boundaries. Public catalog data is exposed selectively; authenticated customer, seller, and administrator access is additionally restricted by Supabase Row Level Security (RLS) and role checks.

## Database

The SQL migrations in `supabase/migrations/` are the source of truth for the current schema. They define:

- Profiles and seller profiles.
- Categories and products.
- Orders and order items (schema only; order creation and tracking flows are not implemented).
- Customer shopping bags and bag items.
- Customer delivery addresses.

Payments, refunds, reviews, notifications, seller-order records, product-image records, and inventory-movement records are not part of the current migrations.

The repository does not include a catalog seed script or a Supabase CLI project configuration. Add categories and active products through a trusted database workflow before expecting the public catalog to contain listings.

## Security

- Supabase Auth sessions are read and refreshed through the server-side Supabase client and the application proxy.
- Database tables use RLS policies for user-, seller-, and administrator-scoped access.
- Role changes and seller-application reviews are enforced by database functions that perform their own administrator checks.
- Server Actions validate submitted values and verify the current user before performing account-scoped operations.
- Authentication rate limits use Upstash; the rate-limit check fails closed when its required configuration is unavailable.
- Do not expose privileged database credentials in browser code or commit secrets. The application uses Supabase's public publishable key (with support for the legacy anon-key variable); it does not require a service-role key in the client.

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
2. In the Supabase SQL Editor, run the migration files once, in filename order:
   - `supabase/migrations/202611270001_marketplace_auth_catalog_and_rls.sql`
   - `supabase/migrations/202611270002_grant_public_admin_check.sql`
   - `supabase/migrations/202611270003_public_catalog_sellers.sql`
   - `supabase/migrations/202611270004_marketplace_cart_addresses.sql`
3. Configure Supabase Auth for email and password sign-in. Add the local callback `http://localhost:3000/auth/callback` to the allowed redirect URLs, and add the appropriate callback URL for each deployed environment.
4. Create a local `.env.local` file in the repository root and set the variables listed below.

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
```

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required for Supabase access. Existing projects using the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` are also supported.
- `KV_REST_API_URL` and `KV_REST_API_TOKEN` are required for authentication rate limiting. Sign-in, registration, and password recovery return a temporary-unavailable response if the rate limiter cannot be reached or configured.
- `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` is optional. Set it to `http://localhost:3000/auth/callback` only when you need to override the local email callback URL. Do not leave a localhost override configured in production.
- `VERCEL_URL` is provided by Vercel and is used to construct the deployed authentication callback URL when no override is set.

A Supabase service-role key is not required by the application runtime and must never be added to a `NEXT_PUBLIC_` variable.

## Development checks

Available package scripts:

```bash
pnpm dev
pnpm build
pnpm start
```

TypeScript can be checked with:

```bash
pnpm exec tsc --noEmit
```

Automated unit and end-to-end test suites are not configured yet; there are no `test` or `test:e2e` scripts in `package.json`.

## Deployment notes

The application is built with Next.js and is suitable for deployment to Vercel with Supabase as its database and authentication provider. A production deployment requires:

- Applying the database migrations to the intended Supabase project.
- Configuring the Supabase and Upstash environment variables in the deployment environment.
- Adding the deployed `/auth/callback` URL to Supabase Auth's allowed redirect URLs.
- Provisioning the first administrator through a trusted database workflow.
- Adding categories and active products through a trusted database workflow.

Payment processing and order placement are not ready for production because they have not been implemented. No deployment URL is documented here because a production deployment has not been verified as part of this README update.

## Roadmap

Status reflects the code currently present in the repository. A checked stage is limited to the scope named; it does not imply that later-stage functionality is complete.

- [x] **Stage 1 — Project foundation and storefront design**
- [x] **Stage 2 — Supabase database, authentication, and authorization**
- [x] **Stage 3 — Product browsing, search, and filtering**
- [ ] **Stage 4 — Cart, addresses, and checkout** — Persistent cart and saved addresses are available; order placement and payment are pending.
- [x] **Stage 5 — Seller registration and dashboard** — Seller application, review, and an overview dashboard are available; product CRUD is not.
- [ ] **Stage 6 — Product management and inventory**
- [ ] **Stage 7 — Paystack payment integration**
- [ ] **Stage 8 — Full admin dashboard** — Role management and seller review are available; broader marketplace management is pending.
- [ ] **Stage 9 — Automated testing and security review** — No automated test suite is configured.
- [ ] **Stage 10 — Production deployment and portfolio documentation** — Deployment readiness has not been verified.

Potential future work includes product and inventory management, image uploads, order placement and fulfillment, payment processing, expanded administrator tools, and automated tests. These items are planned, not current features.

## License

No `LICENSE` file is currently included. Choose and add a license before distributing the project as open source; until then, do not assume the code is licensed for reuse.
