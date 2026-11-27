# MarketPlace production release runbook

This runbook is a gated procedure, not evidence that production is ready. Current status remains **NO-GO**: Docker-backed database migrations, RLS and authenticated customer/seller/admin workflows have not been validated in this environment; checkout is hard-disabled. No hosted Supabase project or production deployment was changed for this review.

## Release go/no-go checklist

Before a release owner approves deployment, verify each item and attach evidence to the release record:

- [ ] Review the exact source commit and complete PR diff; obtain required code-owner and business approvals. Never treat a preview build as a production approval.
- [ ] Confirm `pnpm install --frozen-lockfile`, `pnpm audit`, `pnpm audit --prod`, `pnpm test`, `pnpm exec tsc --noEmit`, and `pnpm build` pass on the release commit.
- [ ] In a Docker-capable isolated environment, reset the local Supabase stack, apply every migration, seed disposable users, pass `pnpm test:local:supabase`, and complete the customer, seller, admin, auth recovery, and authorization workflows in the README.
- [ ] Review the migration diff, RLS policies, grants, triggers, scheduled jobs, and exact target Supabase project reference. Confirm no migration depends on undocumented manual state.
- [ ] Verify a restorable backup and rehearse restoration in a separate non-production project. Identify the person authorized to approve restoration or forward-fix decisions.
- [ ] Confirm Vercel project/repository/team, root directory, production branch, build command, Node and pnpm versions, domains, analytics, runtime, response headers, and every required environment variable against the Vercel checklist below.
- [ ] Confirm Supabase Auth Site URL, exact production and approved preview callback allow-lists, email confirmation, SMTP delivery, password and recovery settings.
- [ ] Provision and verify the first administrator through the trusted procedure below; disable or remove temporary elevated access and retain an audit record.
- [ ] Confirm public catalog content, seller/product moderation, category setup, privacy/terms/contact procedures, support ownership, operational monitoring, and incident contacts are ready.
- [ ] Keep order creation, checkout, and payment activation disabled unless all additional financial launch conditions below have separate written approval.
- [ ] Deploy to a preview first, run smoke and accessibility checks, approve the exact deployment, then promote using the agreed release procedure. No production promotion is authorized by this document.

## Supabase migration and backup checklist

1. **Identify and freeze scope.** Record the intended project name/reference, region, migration filenames and checksums, release commit, expected schema changes, required extensions, scheduled jobs, and an owner. Do not rely on a linked CLI project being the correct target.
2. **Validate in isolation.** Start the Docker-backed local stack, run `pnpm supabase:local:reset`, `pnpm supabase:local:env`, `pnpm supabase:local:seed`, and `pnpm test:local:supabase`. Complete the authenticated manual workflows documented in the README. A local pass is required but does not prove hosted settings or production data quality.
3. **Review backup readiness.** Before a hosted schema change, confirm the project’s backup/PITR coverage and retention with the Supabase owner, record the latest known-good recovery point, and take an approved pre-change logical backup when appropriate. Keep encrypted backup files in approved storage, restrict access, and verify checksums. A backup is not proven until a restore has been exercised in an isolated project.
4. **Preflight the target.** Confirm the project reference and environment through the authorized release console, ensure the database is healthy and has adequate capacity, check `pg_cron` availability and the expected migration prerequisites, and capture migration history and relevant scheduled-job state. Check for existing duplicates or conflicting records without modifying them.
5. **Apply with approval.** Use the organization’s reviewed migration runner and change window. Apply forward-only migrations in filename order, capture output, and stop on the first error; do not improvise partial SQL in a hosted editor. No hosted changes are in scope for this current review.
6. **Verify after migration.** Check schema objects, grants, RLS enabled/forced policies as intended, function security/search paths, indexes, extension versions, cron job count/schedule, and application smoke flows. Compare the expected migration list with database migration history.
7. **Record evidence.** Save project reference, approver, operator, UTC start/end, migration version/checksum, backup/recovery point, result, validation queries, and any follow-up actions in the release record. Never attach secrets or customer data.

## First administrator provisioning

Public sign-up always creates a customer profile; it must never grant administrator access. There is no self-service admin bootstrap route. A designated database owner must perform this once through an audited, trusted SQL session after the profile exists:

1. Create the intended account through the approved Supabase Auth process, require email verification, and confirm its email and UUID from the Auth user list. Do not ask the user to send passwords, session tokens, or service-role credentials to the engineering team.
2. Confirm that the selected Auth user is the intended operator and that their `public.profiles` row exists with the default `customer` role. Confirm the production project reference again.
3. In a transaction, update only that profile UUID to `role = 'admin'`, then verify the affected row count is exactly one and verify the same profile now has `role = 'admin'`. If either check differs, roll back. Do not insert an arbitrary profile or weaken the `handle_new_user` default.
4. Commit only after both checks pass. Have the operator sign in normally and verify the protected admin page and minimum necessary permissions. Record the approval, operator, project reference, account identifier, and timestamp without recording authentication secrets.
5. Maintain at least two individually attributable administrators once business policy permits, review the roster periodically, and remove access through the protected admin workflow or audited database procedure. Never remove the last administrator accidentally.

Example transaction template (replace the email with the approved account and inspect the target UUID before executing; run only through the trusted release workflow):

```sql
begin;

select id, email
from auth.users
where lower(email) = lower('approved-admin@example.com')
  and email_confirmed_at is not null
for update;

-- Confirm exactly one intended user and its existing profile before continuing.
update public.profiles
set role = 'admin', updated_at = now()
where id = 'REPLACE_WITH_VERIFIED_AUTH_USER_UUID'
  and exists (
    select 1 from auth.users
    where id = 'REPLACE_WITH_VERIFIED_AUTH_USER_UUID'
      and lower(email) = lower('approved-admin@example.com')
      and email_confirmed_at is not null
  );

-- Require one updated row, then verify the same UUID/email/role before COMMIT.
select p.id, u.email, p.role
from public.profiles p
join auth.users u on u.id = p.id
where p.id = 'REPLACE_WITH_VERIFIED_AUTH_USER_UUID';

-- COMMIT only after manual verification; otherwise ROLLBACK.
```

This controlled bootstrap bypasses the application’s admin-only role-change RPC by necessity. Keep it restricted to a trusted database operator, review the SQL, and do not reuse this template for ordinary role changes.

## Rollback and recovery

- **Application-only failure:** stop promotion, preserve the failing deployment and logs, then use Vercel’s deployment rollback to the last known-good deployment. Verify the domain serves that deployment and perform a focused smoke test. Rollback does not reverse database changes.
- **Migration failure before commit:** stop immediately, capture the exact error and migration state, and follow the migration owner’s recovery decision. Do not rerun blindly or manually delete partial objects.
- **Migration succeeded but app fails:** pause further migrations and promotion. Determine whether the new schema is backward-compatible with the previous app. Prefer a reviewed forward fix when safe. Restore a database backup only with explicit data-owner approval after assessing writes since the recovery point and the resulting data-loss window.
- **Data corruption or suspected compromise:** follow the incident procedure below, preserve evidence, restrict affected access, and involve the Supabase/Vercel owners. Restore into an isolated project first; do not overwrite production as an experiment.
- **After recovery:** verify auth, RLS, catalog, customer ownership, seller isolation, admin limits, cron, order and payment states, and monitoring. Record the root cause and recovery point. Do not reopen checkout without the separate payment approval gates.

Migrations are forward-only in this repository; no automatic down migration is promised. Never drop data-bearing objects as a routine application rollback.

## Vercel environment variable checklist

Set variables only in the intended Vercel project and required environments. Verify names and presence without copying values into tickets, logs, source code, or this runbook:

- [ ] `NEXT_PUBLIC_SUPABASE_URL` — intended Supabase project URL.
- [ ] `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — publishable/anon key only; never a service or secret key.
- [ ] `KV_REST_API_URL` and `KV_REST_API_TOKEN` — Upstash auth rate-limit service; authentication fails closed if unavailable.
- [ ] `VERCEL_URL` and `VERCEL_PROJECT_PRODUCTION_URL` — Vercel-managed values used for environment-specific callback construction; confirm they resolve to the expected host.
- [ ] `NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL` — absent in production; use only for explicit local override.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` and optional server-side `SUPABASE_URL` — only when an explicitly approved server payment operation requires the admin client; do not expose with `NEXT_PUBLIC_`.
- [ ] `PAYSTACK_SECRET_KEY` and `PAYSTACK_WEBHOOK_SECRET` — unset while payments are gated; if test mode is separately authorized, test-only credentials and server-only variables. Never use live credentials in previews or this review.
- [ ] `PAYSTACK_NGN_PRICING_APPROVED`, `PAYSTACK_ALLOW_LEGACY_WEBHOOK_SIGNATURE` — remain unset/false by default; legacy signature support is test-only and disabled unless explicitly required.
- [ ] Check for stale, duplicate, or unexpected variables across Production, Preview, and Development. Do not echo values into terminal output.

The application contains a hard code-level payment release lock as a separate defense. Do not remove it as an operational workaround.

## Payment activation checklist — separate approval required

Payment activation is not approved by completion of this runbook. Checkout remains hard-disabled; no live Paystack credentials or hosted migrations are permitted in the current release-blocker work.

Before any future test-mode activation, require all of the following: Docker-backed migrations and RLS/payment suite pass; authenticated customer/seller/admin tests pass; NGN-only price policy and legacy USD handling are documented; shipping/tax, commissions, payouts, refunds, disputes, chargebacks, reconciliation ownership, support response, and customer terms are decided; sandbox test credentials are provisioned directly into the correct Vercel environment; webhook endpoint, signature verification, idempotency, retries, reservation expiry and late-success handling are verified end-to-end; and a named business/security owner signs off. Test activation remains isolated from production funds.

Live payment activation requires a separate business and security approval, finance reconciliation plan, refund and dispute policy, verified settlement and operational ownership, compliance review, and a tested rollback/disable path. Never infer approval from test-mode success. Never set a live key while the code lock is enabled or bypass the lock to test a live transaction.

## Incident and recovery checklist

1. Declare the incident, assign an incident lead and technical owner, record UTC times, affected deployment/project references, symptoms, and a private channel. Do not put secrets or customer payment details in public tickets.
2. For suspected payment/security incident, disable payment routes through the approved code-level release gate and remove/rotate affected credentials in the owning provider. Do not delete webhook/audit evidence or modify hosted data without the incident lead and data owner approval.
3. For suspected account compromise, use Supabase/Vercel controls to revoke affected sessions or keys, restrict the account, preserve audit evidence, and confirm remaining admin access. Avoid exposing customer or credential data while investigating.
4. Capture deployment IDs, sanitized error codes, timestamps, relevant webhook/event IDs and request IDs, and the last known-good release/database recovery point. Avoid logging raw authorization headers, cookies, service keys, full payment payloads, or unnecessary personal data.
5. Assess whether a Vercel deployment rollback is sufficient. Treat database/schema and financial state independently; stop writes or affected workflows only through approved controls. Escalate restoration decisions because restoring a backup can discard later writes.
6. Notify the assigned business, security, finance, and customer-support owners according to the incident policy. Communicate only confirmed impact and approved guidance.
7. Recover in an isolated environment where possible, verify auth/RLS/data consistency, then require incident-lead approval before restoring public traffic. Keep checkout disabled until financial reconciliation and payment-state review are complete.
8. Record actions, evidence, customer-impact assessment, root cause, follow-ups, and a blameless review. Rotate credentials again if their exposure cannot be ruled out.

## Dependency advisory investigation

The pre-update `pnpm audit` report contained 29 advisories: 2 high, 23 moderate, and 4 low. Every finding was marked development-only and traced through the root `shadcn` CLI dependency graph; none was in the production dependency graph. `pnpm audit --prod` was clean before the change. Versions below are the audited lockfile resolutions. Package path notation starts at the project root (`.`).

| Package / locked version | Advisory count and affected behavior | Exact dependency paths | Minimum reported fixed version |
| --- | --- | --- | --- |
| `body-parser@2.2.2` | 2: request-size enforcement bypass and compressed-body trailing-byte DoS | `.>shadcn>@modelcontextprotocol/sdk>express>body-parser`; `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser` | `>=2.4.0` |
| `hono@4.12.25` | 17: repeated-header handling, cross-request JSX/SSR state, JSX escaping/XSS, CORS/language middleware complexity, proxy headers, SSG path traversal, nested body parsing, URL-fragment parsing, static-path decoding, mount/router middleware bypasses, CSS injection, CSRF hyperlink-audit handling, and multipart form validation | `.>shadcn>@modelcontextprotocol/sdk>hono`; `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server>hono` | `>=4.13.16` |
| `@hono/node-server@1.19.14` | 3: encoded-backslash path traversal, double-decoding static paths, and backslash path interpretation bypass | `.>shadcn>@modelcontextprotocol/sdk>@hono/node-server` | `>=2.1.3` |
| `postcss-selector-parser@7.1.1` | 2: uncontrolled AST recursion and quadratic selector parsing DoS | `.>shadcn>postcss-selector-parser` | `>=7.1.6` |
| `qs@6.15.2` | 3: array-limit bypass, attacker-controlled `isBuffer` DoS, and comma-array `toString` TypeError DoS | `.>shadcn>@modelcontextprotocol/sdk>express>qs`; `.>shadcn>@modelcontextprotocol/sdk>express>body-parser>qs`; `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>qs`; `.>shadcn>@modelcontextprotocol/sdk>express-rate-limit>express>body-parser>qs` | `>=6.16.1` |
| `zod@3.25.76` | 1 high: memory exhaustion on oversized constrained collections | `.>shadcn>zod`; `.>shadcn>zod-to-json-schema>zod`; `.>shadcn>@modelcontextprotocol/sdk>zod`; `.>shadcn>@modelcontextprotocol/sdk>zod-to-json-schema>zod` | `>=4.6.6` per the advisory; crossing from v3 to v4 would be a major transitive change if handled in isolation |
| `minimatch@10.2.5` | 1 moderate: glob-parts amplification DoS | `.>shadcn>ts-morph>@ts-morph/common>minimatch` | `>=11.0.1` (major transitive update if overridden in isolation) |

**Resolution tested:** `shadcn` was advanced from the resolved 4.19.0 to 4.23.1 within the existing `^4.x` range. This refreshed the transitive graph without production dependency changes or hand-written overrides; the post-update full audit and production audit each reported zero advisories. `pnpm test`, TypeScript checking, the isolated browser suite, and the full production build passed after the update. This is a supply-chain finding resolution, not proof of overall production readiness.

## Browser test scope and limits

`pnpm test:e2e` runs Playwright against a local Next.js dev server and a loopback-only mock Supabase HTTP service. The mock supplies deterministic catalog fixtures and intentionally has no connection string or credentials for hosted Supabase. Tests cover public storefront navigation, product search/category filtering, empty states, sign-up form browser constraints, and a 369×560 mobile viewport. They do **not** authenticate real users, validate RLS, execute real server actions against Supabase, test payment routes, or replace the Docker-backed database suite. Real authenticated workflows remain blocked pending a Docker-capable isolated environment.
