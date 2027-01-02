begin;

-- HR retains organization-wide visibility of branches and HRIS/payroll.
-- HR must not read operational products, stock, sales, or sale-item data.
drop policy if exists products_select_branch on public.products;
create policy products_select_branch
on public.products for select to authenticated
using (private.has_branch_access(
  organization_id, branch_id, array['owner','admin','manager','staff']
));

drop policy if exists stock_movements_select_branch on public.stock_movements;
create policy stock_movements_select_branch
on public.stock_movements for select to authenticated
using (private.has_branch_access(
  organization_id, branch_id, array['owner','admin','manager','staff']
));

drop policy if exists sales_select_branch on public.sales;
create policy sales_select_branch
on public.sales for select to authenticated
using (private.has_branch_access(
  organization_id, branch_id, array['owner','admin','manager','staff']
));

drop policy if exists sale_items_select_branch on public.sale_items;
create policy sale_items_select_branch
on public.sale_items for select to authenticated
using (
  exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and private.has_branch_access(
        s.organization_id, s.branch_id,
        array['owner','admin','manager','staff']
      )
  )
);

commit;
