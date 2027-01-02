# Supabase migrations

Target DEV project: `nts-flow-v2` / `ixyehmuyujljkjprtkrx` / `ap-southeast-1`.

The live DEV migration history was rechecked on 2027-01-03. The version prefix of each retained migration source file must match the applied version below. Never replay an applied version.

## Applied in Supabase DEV

- `20261229133132_v2_initial_multitenant_erp_hris`
- `20261229133321_v2_add_foreign_key_indexes`
- `20261229143020_guided_tour_progress.sql`
- `20261229160841_sales_atomic_rls_void_audit.sql`
- `20261229161001_sales_audit_immutable_and_void_guard.sql`
- `20261229161127_sales_role_helper_api_usage.sql`
- `20261229163408_role_scoped_hr_inventory_security`
- `20261229163432_payroll_transition_guard`
- `20261229163853_tighten_org_employee_rpc_access.sql`
- `20261229164231_inventory_payroll_operations.sql`
- `20261229164318_payroll_atomic_create.sql`
- `20261229165333_hr_compensation_payroll_components.sql`
- `20261229172959_master_admin_donation_controls.sql`
- `20261229173641_harden_master_admin_rpc_wrappers.sql`
- `20261230050008_affiliate_smart_link_router` — legacy history entry; source intentionally not reconstructed.
- `20261230051808_allow_blibli_short_links` — legacy history entry; source intentionally not reconstructed.
- `20261231044316_atomic_sales_inventory_permissions.sql`
- `20261231044329_hris_attendance_leave_foundation.sql`
- `20261231044333_employee_auth_identity.sql`
- `20261231044405_employee_self_service_portal.sql`
- `20261231044409_stock_adjustment_manager_guard.sql`
- `20261231044411_employee_member_access_guard.sql`
- `20261231044413_retire_legacy_smart_link_rpcs.sql`
- `20261231080640_master_admin_member_directory.sql`
- `20261231084627_blibli_affiliate_generated_url.sql`
- `20261231084645_grant_blibli_smart_link_insert.sql`
- `20261231093610_fix_sales_audit_and_payroll_run.sql`
- `20261231093651_harden_anon_access_and_payroll_input.sql`
- `20261231093815_tighten_hr_read_scope.sql`
- `20261231100556_index_uncovered_foreign_keys.sql`
- `20270101145050_optimize_organizations_insert_policy.sql`
- `20270101145107_refine_organizations_insert_jwt_initplan.sql`
- `20270101151135_enforce_payroll_status_transitions.sql`
- `20270102062926_revoke_sales_audit_trigger_execute.sql`
- `20270102074913_multibranch_access_control_foundation.sql`
- `20270102074927_branch_aware_sales_and_stock_rpcs.sql`
- `20270102075028_hris_branch_snapshot_enforcement.sql`
- `20270102085552_enforce_payroll_employee_org_branch_consistency.sql`
- `20270102085940_scope_sale_items_select_to_branch_access.sql`
- `20270102092244_restrict_internal_branch_and_hris_function_execution.sql`
- `20270102190423_split_branch_assignment_rls_policies.sql`
- `20270102190756_employee_payroll_self_service.sql`
- `20270102190917_exclude_hr_from_operational_branch_data.sql`
- `20270102191450_profiles_select_org_admin_members.sql`
- `20270102191714_merge_profiles_select_policy.sql`

## Deferred / not applied

- `20261230150000_master_admin_marketplace_foundation.sql` — intentionally deferred per project scope. Do not apply until marketplace work is explicitly resumed.

## QA and safety notes

- Multi-branch policy split removes the overlapping permissive SELECT policy on `branch_member_assignments`.
- Employee payroll slip RPC returns only the authenticated employee's own paid slip fields; it does not expose the organization-wide payroll run total.
- HR retains organization-wide branch/HRIS/payroll visibility but is explicitly excluded from products, stock movements, sales and sale-item reads.
- Owner/Admin/HR can read active organization member display names for branch assignment management; this is consolidated with self-read into one SELECT policy to avoid duplicate permissive policy warnings.
- Migration `employee_payroll_self_service` replaced a pre-existing untracked function signature. Its migration explicitly drops the old public wrapper and private implementation before recreating the reduced return shape.
- The applied history and migration source filenames were reconciled after audit. Keep them aligned when adding migrations.
- All database changes in this workflow target DEV only. No Production database changes, reset, or replay are authorized.
