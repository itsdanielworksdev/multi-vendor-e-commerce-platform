# MarketPlace — Project Presentation Pack

**Portfolio briefing · Recruiter-ready demonstration milestone**  
**Project:** Multi-vendor marketplace for independent sellers  
**Evidence baseline:** repository review and checks run in this workspace on November 28, 2026

> **Scope note:** This is a portfolio/demo project in active development, not a production-readiness claim. Checkout is disabled. Do not describe database/RLS protections as independently verified, or claim working real payments.

## 1. Professional project overview

MarketPlace is a full-stack multi-vendor commerce demonstration that brings independent sellers and customers together in one storefront. Customers can browse a multi-seller catalog, explore seller storefronts, manage an account and shopping bag, and view order history. Sellers have tools for product and inventory management, with a demonstration-only fulfillment journey. Administrators have controls for seller applications, catalog moderation, categories, and recent-order visibility.

The project emphasizes a complete product experience across customer, seller, and administrator roles, as well as honest boundaries: the storefront can be demonstrated with isolated fictional data, while checkout and payment activation remain off.

**Suggested positioning:** Full-stack marketplace prototype; Next.js and Supabase; role-oriented workflows; isolated non-payment demonstration mode.

## 2. Problem MarketPlace solves

Independent sellers often need a place to present products and storefront identity, while customers need a consistent way to discover and compare offerings from multiple makers. A marketplace also has operational workflows beyond browsing: product publication and inventory, seller onboarding, account management, and administrative moderation.

MarketPlace demonstrates how these needs can be represented in one application rather than as disconnected storefronts. Its intended value in a portfolio is the end-to-end system design and role-specific experience—not a claim that it currently processes commerce transactions or is ready to operate a live business.

## 3. Main features by role

### Customers
- Browse and search the public catalog; filter by category, price, and availability, and sort results.
- View product details and approved seller storefronts.
- Register and sign in with email/password; manage profile and saved delivery addresses.
- Use an account-scoped shopping bag and review order history.
- View the payment-free demo order timeline. Checkout remains disabled; demo data is not a paid purchase.

### Sellers
- Apply to become a seller, subject to administrator review.
- Use a role-protected dashboard with store details, catalog counts, and low-stock visibility.
- Create and edit products; manage draft/publish/archive state and inventory. Archiving hides a listing without deleting historical references.
- View a seller-scoped queue for local/demo order items and move demo fulfillment forward through processing, shipped, and delivered, with demonstration carrier/reference details.
- Seller order states are not real carrier events, and real-order fulfillment and seller analytics are outside current scope.

### Administrators
- Review seller applications and manage account roles through privileged, permission-checked routines.
- Manage categories and moderate product visibility/inventory.
- Review recent profiles, seller applications, and orders, including visible demo fulfillment context.
- Order oversight is read-only; advanced analytics and financial administration are not implemented.

## 4. Technology stack and architecture

| Layer | Implementation |
|---|---|
| Web app | Next.js 16 App Router, React 19, TypeScript |
| Styling / UI | Tailwind CSS 4, project styles, Base UI, Lucide React |
| Server-side application | Next.js Server Components, Server Actions, Route Handlers |
| Data and identity | Supabase PostgreSQL and Supabase Auth; `@supabase/ssr`, `@supabase/supabase-js` |
| Input validation | Zod |
| Authentication rate limiting | Upstash Redis REST and `@upstash/ratelimit` |
| Observability UI | Vercel Analytics package |
| Tests / tooling | Vitest, Playwright, Supabase CLI; pnpm |

**Architecture at a glance:** App Router pages render the storefront and role-specific areas. Server-side page/data code queries Supabase via shared clients under `lib/supabase/` and marketplace catalog helpers. Server Actions handle authenticated profile, seller, cart, address, and catalog mutations. Route Handlers contain payment-related endpoints, but application-level payment release remains locked. SQL migrations define PostgreSQL tables, policies, functions, and constraints. Browser storefront tests use a local mock Supabase service; local database security tests are a separate Docker-dependent suite.

**Key route map:** `/` storefront; `/products/[slug]` product details; `/stores/[sellerId]` seller storefront; `/demo/orders` isolated demo journey; `/auth/*` identity flows; `/account/*` customer area; `/cart` and `/checkout` (checkout disabled); `/seller/*` seller tools; `/admin` admin console.

## 5. Important technical implementations and security considerations

- **Role-separated workflows:** Customer, seller, and administrator interfaces are distinct. Server-side actions check session and role before protected mutations; important seller/admin operations also use narrowly scoped database functions.
- **Catalog and inventory rules:** Server-side validation is used for product price/inventory inputs. Product archival is preferred over hard deletion to preserve order references.
- **Order snapshots and currencies:** Migrations define order-item snapshots and currency handling. New listings default to NGN; existing USD records are preserved rather than silently converted or relabeled.
- **Fulfillment boundary:** The demo fulfillment migration and routines model seller-scoped, forward-only item status changes, required demo tracking details, and a distinct demo marker. These statuses are kept separate from payment status.
- **Authentication safeguards:** Supabase Auth is integrated with server-side session handling. Auth endpoints use Upstash-backed rate limiting and fail closed when that service is unavailable. Callback destinations are constrained to same-origin paths according to project documentation.
- **Payment hard-stop:** Paystack-related code and migrations exist, but the release gate defaults off and the code-level release lock keeps checkout disabled. The presence of payment code is not evidence of a successful payment integration or transaction.
- **Secrets:** Privileged Supabase and payment credentials must remain server-side and must never be exposed under `NEXT_PUBLIC_*` names. The local database test wrapper is designed to require loopback-only configuration and clear external payment/rate-limit credentials.
- **Important qualification:** These are implementation choices documented in the repository, not an independent certification. The Docker-backed database/RLS suite has not been run in the current workspace. Do not claim verified RLS isolation, hosted database security, or production readiness.

## 6. How isolated demo mode works

There are two distinct demo-related paths:

1. **Static catalog preview:** `MARKETPLACE_DEMO_MODE=true` enables fictional product and seller fixtures in local development/test or Vercel Preview, but not Production. The catalog uses local image assets and sample NGN prices; it does not seed or query Supabase for those demo catalog records. Demo products cannot be added to the real shopping cart.
2. **`/demo/orders` walkthrough:** Fictional customer/seller order examples are bundled as fixtures. Status buttons update temporary in-memory browser state only. They do not call Server Actions, write database orders, alter stock, create a payment, or mark an order paid. This is separate from `/seller/orders`, the authenticated local-Supabase fixture flow.

Production is fail-closed for the static demo flag: `VERCEL_ENV=production` disables demo mode, and a production Node environment without an explicit non-production Vercel environment also disables it. Demo fulfillment is explicitly not proof of shipping, payment, or delivery events.

## 7. Development process using V0 and AI-assisted development

A credible portfolio description should characterize this as iterative, AI-assisted product development rather than imply that an AI generated a finished production system autonomously. The repository shows a staged workflow: establish the existing application and requirements; inspect and refine the customer, seller, and administrator journeys; implement features in the Next.js/Supabase architecture; add focused unit and browser checks; document test boundaries and release gates; and keep risky external operations—hosted database changes, deployment, and payments—out of the demo milestone.

V0 can be described as the development environment used to iterate on interface and application code with AI assistance. The developer remains responsible for architecture choices, review of generated changes, verification, and accurate communication of what is and is not tested. For interviews, give one concrete example from your own development history (a feature you directed, a design/architecture decision you made, or a test/bug you personally resolved) rather than claiming an unverified specific AI contribution.

## 8. Testing results: passed vs. not run

### Passed in this workspace during preparation of this pack
- `pnpm test` — **passed:** 7 test files, 44 tests.
- `pnpm exec tsc --noEmit` — **passed:** exit code 0, no diagnostics.

These results cover the current workspace's unit-test and TypeScript checks only. They do not establish production correctness, security, integration behavior, or payment operation.

### Not executed in this workspace during preparation
- `pnpm test:e2e` — not run in this session. The repository documents Playwright storefront smoke coverage using a mock Supabase service and a narrow mobile viewport; do not present it as a fresh pass without running it.
- `pnpm test:local:supabase` and the local migration/reset/seed workflow — not run. They require a Docker-backed local Supabase stack. The repository explicitly records the database migrations, RLS/security suite, and authenticated customer/seller/admin workflows as unverified in this sandbox.
- Live/hosted Supabase, hosted RLS behavior, and production workflows — not tested here and not claimed.
- Real payment/Paystack transactions — not tested; checkout is disabled.
- A production build — not run for this presentation-pack task. Avoid claiming it passed based on this session.

**Accurate recruiter wording:** “The current unit suite and TypeScript check pass. Browser smoke tests and Docker-backed database/RLS workflows are separate checks and were not run in this verification session. Checkout and real payments are disabled.”

## 9. Known limitations and deferred commercial features

- Checkout/order placement and real payment processing are disabled. No successful real payment is demonstrated.
- Database migrations and RLS policies exist, but the database/RLS suite and authenticated role-isolation workflows are not verified in this environment.
- `/demo/orders` is client-side temporary state, not persisted order management. Its tracking references are fictional.
- The project does not provide product image uploads; product records use image URLs.
- Real shipping-provider integration and real-order fulfillment are not implemented.
- Seller payouts, commissions, refunds, disputes, and financial reconciliation are not enabled or complete.
- Reviews, notifications, advanced analytics, and inventory movement/audit features are outside current scope.
- Deployment configuration and live hosted behavior are not verified by this presentation work.

These are reasonable future milestones, not features to imply in a recruiter walkthrough.

## 10. Recommended screenshots for a recruiter walkthrough

Capture real screenshots from the running demo only; do not fabricate customer data or present static demo state as a persisted transaction. Keep a visible “Demo / checkout disabled” context wherever appropriate.

1. **Storefront landing:** Editorial header, catalog grid, search/filter controls, category treatment, and product imagery.
2. **Catalog filtering:** A meaningful search/category/price/availability state that demonstrates discovery without clutter.
3. **Product detail:** Product description, seller identity, price/currency, stock state, and clear cart boundary for demo-only catalog data.
4. **Seller storefront:** Store profile and active catalog, showing the multi-seller model.
5. **Customer account/cart:** Account or bag view with an explicit indication that checkout is disabled; avoid any real personal information.
6. **Demo orders timeline:** Customer/seller demo lifecycle and clear not-paid labeling; ideally show before/after status only if the UI labels it as temporary demo state.
7. **Seller dashboard / seller orders:** Catalog/inventory overview and seller-scoped demo order queue, with fake tracking clearly identified as demo data.
8. **Admin console:** Seller applications, category/catalog moderation, and read-only recent-order oversight. Use only local/disposable demo accounts.
9. **Mobile storefront:** Narrow-screen catalog and navigation, showing a readable layout without horizontal overflow.

Suggested sequence: storefront → product/seller detail → customer view → seller queue → admin console → mobile storefront. Do not capture credentials, private configuration, real users, or payment forms as evidence of working payments.

## 11. Concise project descriptions

### LinkedIn
Built MarketPlace, a full-stack multi-vendor marketplace demo using Next.js 16, React, TypeScript, and Supabase. It brings together customer product discovery and account flows, seller catalog/inventory tools, administrator moderation, and a clearly isolated payment-free fulfillment walkthrough. Unit tests and TypeScript checks pass; database/RLS workflows and real payments are not claimed as verified, and checkout remains disabled.

### Portfolio website
**MarketPlace — Multi-vendor marketplace demo**  
A role-based commerce prototype for customers, independent sellers, and administrators. Built with Next.js, TypeScript, Supabase, and Tailwind CSS, it demonstrates catalog discovery, seller product management, moderation, and isolated demo order fulfillment. Checkout is disabled; the project is presented as a demonstration, not a production commerce platform.

---

**Review note:** This pack was prepared from the repository documentation/source review and the two checks reported above. No application code, database, Git settings, deployment, or payment configuration was changed. The pack itself is a standalone review artifact and has not been published.
