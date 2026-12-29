# Supabase migrations

Target: `nts-flow-v2` / `ixyehmuyujljkjprtkrx` / `ap-southeast-1`.

This stacked PR carries the initial database baseline plus the Master Admin migration files. The live project already has additional applied ERP/HRIS migrations whose source reconstruction is staged in PR #3; do not interpret this branch's shorter file list as an empty migration history.

Applied versions include:
- `20261229133132_v2_initial_multitenant_erp_hris.sql`
- `20261229133321_v2_add_foreign_key_indexes.sql`
- `20261229172959_master_admin_donation_controls.sql`
- `20261229173641_harden_master_admin_rpc_wrappers.sql`

The remaining applied versions are documented and restored in the stacked PR #3 migration ledger. No migration in this PR stack has been applied by these code changes. Do not reset the project or replay applied versions; review the live catalog and apply only explicitly approved forward-only migrations to DEV.
