-- HR should see HR records, not sales or inventory records.
drop policy if exists products_select_member on public.products;
create policy products_select_member
on public.products for select to authenticated
using (private.has_org_role(organization_id,array['owner','admin','manager','staff']));

drop policy if exists sales_select_member on public.sales;
create policy sales_select_member
on public.sales for select to authenticated
using (private.has_org_role(organization_id,array['owner','admin','manager','staff']));

drop policy if exists sale_items_select_member on public.sale_items;
create policy sale_items_select_member
on public.sale_items for select to authenticated
using (exists (
  select 1 from public.sales s
  where s.id = sale_items.sale_id
    and private.has_org_role(s.organization_id,array['owner','admin','manager','staff'])
));

drop policy if exists sales_audit_select_member on public.sales_audit_log;
create policy sales_audit_select_member
on public.sales_audit_log for select to authenticated
using (private.has_org_role(organization_id,array['owner','admin','manager','staff']));
