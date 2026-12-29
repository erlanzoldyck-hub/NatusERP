-- Secondary indexes added after the initial schema.
-- Already applied to nts-flow-v2 as migration 20261229133321. Do NOT replay manually.
create index branches_org_idx on public.branches (organization_id);
create index employees_branch_idx on public.employees (branch_id);
create index employees_org_idx on public.employees (organization_id);
create index organization_members_user_idx on public.organization_members (user_id,status);
create index organizations_created_by_idx on public.organizations (created_by);
create index payroll_items_employee_idx on public.payroll_items (employee_id);
create index payroll_runs_org_period_idx on public.payroll_runs (organization_id,period_start desc);
create index products_branch_idx on public.products (branch_id);
create index products_org_idx on public.products (organization_id);
create index sale_items_product_idx on public.sale_items (product_id);
create index sale_items_sale_idx on public.sale_items (sale_id);
create index sales_branch_idx on public.sales (branch_id);
create index sales_created_by_idx on public.sales (created_by);
create index sales_org_date_idx on public.sales (organization_id,sold_at desc);
create index stock_movements_created_by_idx on public.stock_movements (created_by);
create index stock_movements_org_date_idx on public.stock_movements (organization_id,occurred_at desc);
create index stock_movements_product_idx on public.stock_movements (product_id);
