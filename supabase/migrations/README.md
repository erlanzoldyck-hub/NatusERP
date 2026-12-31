# Supabase migrations

Target: `nts-flow-v2` / `ixyehmuyujljkjprtkrx` / `ap-southeast-1`.

## Applied in Supabase DEV

The following versions are recorded in the live DEV migration history:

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
- `20261230050008_affiliate_smart_link_router` — legacy database migration; source intentionally retained only in migration history.
- `20261230051808_allow_blibli_short_links` — legacy database migration; source intentionally retained only in migration history.
- `20261231044316_atomic_sales_inventory_permissions.sql`
- `20261231044329_hris_attendance_leave_foundation.sql`
- `20261231044333_employee_auth_identity.sql`
- `20261231044405_employee_self_service_portal.sql`
- `20261231044409_stock_adjustment_manager_guard.sql`
- `20261231044411_employee_member_access_guard.sql`
- `20261231044413_retire_legacy_smart_link_rpcs.sql`

The seven forward-only migrations above were applied to DEV in order and verified in live migration history. The employee self-service migration was corrected for a dollar-quote delimiter before application; the repository file reflects the corrected SQL. The Supabase migration versions generated during application are used as the repository filenames so future migration tooling does not replay them.

The sales migrations at 160841/161001/161127 were reconstructed from the live PostgreSQL catalog because their source files were missing. Review the reconstruction before using it on any new environment.

## Deferred / not applied

- `20261230150000_master_admin_marketplace_foundation.sql` — marketplace foundation is intentionally deferred per project scope. Do not apply until marketplace work is explicitly resumed.

No Production database changes are performed by this project workflow. Never reset the DEV project or replay an applied migration version.
