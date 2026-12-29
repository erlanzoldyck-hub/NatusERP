-- NatusERP: role-scoped policies for HR, branch and inventory tables.
-- Applied to project ixyehmuyujljkjprtkrx as migration 20261229163408.
-- Safe policy/index changes only; no application data is modified or deleted.

drop policy if exists branches_tenant_all on public.branches;
create policy branches_select_member on public.branches for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','staff','hr']));
create policy branches_insert_manager on public.branches for insert to authenticated
with check (private.has_org_role(organization_id, array['owner','admin','manager']));
create policy branches_update_manager on public.branches for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager']))
with check (private.has_org_role(organization_id, array['owner','admin','manager']));

drop policy if exists employees_tenant_all on public.employees;
create policy employees_select_hr_team on public.employees for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','hr']));
create policy employees_insert_hr_team on public.employees for insert to authenticated
with check (private.has_org_role(organization_id, array['owner','admin','hr']));
create policy employees_update_hr_team on public.employees for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin','hr']))
with check (private.has_org_role(organization_id, array['owner','admin','hr']));

drop policy if exists stock_movements_tenant_all on public.stock_movements;
create policy stock_movements_select_operator on public.stock_movements for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','staff']));
create policy stock_movements_insert_operator on public.stock_movements for insert to authenticated
with check (
  private.has_org_role(organization_id, array['owner','admin','manager','staff'])
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.products p
    where p.id = product_id and p.organization_id = stock_movements.organization_id
  )
);

drop policy if exists payroll_runs_tenant_all on public.payroll_runs;
create policy payroll_runs_select_hr_admin on public.payroll_runs for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','hr']));
create policy payroll_runs_insert_hr_admin on public.payroll_runs for insert to authenticated
with check (private.has_org_role(organization_id, array['owner','admin','hr']) and status = 'draft');
create policy payroll_runs_update_hr_admin on public.payroll_runs for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin','hr']))
with check (private.has_org_role(organization_id, array['owner','admin','hr']));

drop policy if exists payroll_items_tenant_all on public.payroll_items;
create policy payroll_items_select_hr_admin on public.payroll_items for select to authenticated
using (exists (
  select 1 from public.payroll_runs r
  where r.id = payroll_run_id
    and private.has_org_role(r.organization_id, array['owner','admin','hr'])
));
create policy payroll_items_insert_hr_admin on public.payroll_items for insert to authenticated
with check (exists (
  select 1 from public.payroll_runs r
  where r.id = payroll_run_id and r.status = 'draft'
    and private.has_org_role(r.organization_id, array['owner','admin','hr'])
));
create policy payroll_items_update_hr_admin on public.payroll_items for update to authenticated
using (exists (
  select 1 from public.payroll_runs r
  where r.id = payroll_run_id and r.status = 'draft'
    and private.has_org_role(r.organization_id, array['owner','admin','hr'])
))
with check (exists (
  select 1 from public.payroll_runs r
  where r.id = payroll_run_id and r.status = 'draft'
    and private.has_org_role(r.organization_id, array['owner','admin','hr'])
));

create index if not exists idx_sales_voided_by on public.sales(voided_by) where voided_by is not null;
create index if not exists idx_sales_audit_actor_id on public.sales_audit_log(actor_id);
create index if not exists idx_sales_audit_sale_id on public.sales_audit_log(sale_id);
