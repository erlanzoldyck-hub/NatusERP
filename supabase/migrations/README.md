# Supabase migrations

Target: `nts-flow-v2` / `ixyehmuyujljkjprtkrx` / `ap-southeast-1`.

## Already applied in Supabase (2026-12-29)

The repository filenames below now match the versions recorded in `supabase_migrations.schema_migrations`:

- `20261229133132_v2_initial_multitenant_erp_hris.sql`
- `20261229133321_v2_add_foreign_key_indexes.sql`
- `20261229143020_guided_tour_progress.sql`
- `20261229160841_sales_atomic_rls_void_audit.sql`
- `20261229161001_sales_audit_immutable_and_void_guard.sql`
- `20261229161127_sales_role_helper_api_usage.sql`
- `20261229163408_role_scoped_hr_inventory_security.sql`
- `20261229163432_payroll_transition_guard.sql`
- `20261229163853_tighten_org_employee_rpc_access.sql`
- `20261229164231_inventory_payroll_operations.sql`
- `20261229164318_payroll_atomic_create.sql`
- `20261229165333_hr_compensation_payroll_components.sql`
- `20261229172959_master_admin_donation_controls.sql`
- `20261229173641_harden_master_admin_rpc_wrappers.sql`

The sales migrations at 160841/161001/161127 were reconstructed from the live PostgreSQL catalog because their source files were missing. Review the reconstruction before using it on any new environment.

## New forward-only migrations in this PR stack (NOT applied)

- `20261229190000_atomic_sales_inventory_permissions.sql` — restrict direct writes and make sale/void stock effects atomic.
- `20261230150000_master_admin_marketplace_foundation.sql`
- `20261230180000_hris_attendance_leave_foundation.sql`
- `20261230200000_employee_auth_identity.sql`
- `20261230210000_employee_self_service_portal.sql`

No migration in this PR stack has been applied to DEV or Production. Do not reset the project or replay any applied version. Before applying new migrations, compare the live catalog, review the SQL/RLS changes, apply each pending version exactly once to DEV, and verify the result.

- `20261230220000_stock_adjustment_manager_guard.sql` — forward-only hardening: staff may record inbound/outbound movements; stock balance adjustment is restricted to Owner/Admin/Manager. NOT applied.

- `20261230230000_employee_member_access_guard.sql` — blocks internal employee accounts from broad member/org RLS helpers; employee portal uses dedicated SECURITY DEFINER RPCs. Source-only, not applied.

- `20261230235900_affiliate_smart_link_router.sql` — CuanBalik-style tenant Smart Link: unique capability token, click counter, HTTPS host allowlist, and anonymous token-scoped redirect. Stores original affiliate URLs unchanged. Source-only; NOT applied.
