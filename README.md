# NatusERP v2

Mobile-first ERP + HRIS for Indonesian businesses.

## Stack
- Next.js App Router
- TypeScript
- Supabase Auth + PostgreSQL (existing project: `nts-flow-v2`)
- Supabase SSR cookie sessions
- PWA baseline

## Local development
1. Copy `.env.example` to `.env.local`.
2. Set the Supabase project URL and publishable key.
3. Run `npm install`, then `npm run dev`.

## Database
The Supabase project already has the two migrations listed in `supabase/migrations` applied:
- `20261229133132_v2_initial_multitenant_erp_hris`
- `20261229133321_v2_add_foreign_key_indexes`

**Do not replay these migrations against the existing project.** They are committed as source history. Future schema changes must use new forward-only migrations and be reviewed before applying.

## Security baseline
- RLS enabled on all exposed public tables.
- Organization membership is checked through `private.is_org_member()`.
- Browser code uses only the publishable key.
- Never put service-role keys or database passwords in `NEXT_PUBLIC_*` variables.

## Current scope
This is the authenticated application bootstrap and schema baseline, not a claim that every ERP/HRIS module is complete. Sales, inventory, HR, payroll, accounting, approvals and reporting will be delivered in separately tested increments.

## Dependency security
- Next.js stays on the 15.5 maintenance line; do not use `npm audit fix --force` to jump major versions.
- A scoped npm override pins Next.js's transitive PostCSS to a patched `8.5.23+` release while upstream dependency metadata catches up.
- Keep the generated `package-lock.json` committed and verify `npm audit` in CI after dependency changes.
- The repository now commits `package-lock.json`; CI uses `npm ci` to enforce the patched dependency tree.

