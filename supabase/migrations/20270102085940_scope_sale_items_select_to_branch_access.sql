-- Keep sale line visibility aligned with the parent sale's branch access.
drop policy if exists sale_items_select_member on public.sale_items;
drop policy if exists sale_items_select_branch on public.sale_items;
create policy sale_items_select_branch
on public.sale_items for select to authenticated
using (
  exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and private.has_branch_access(
        s.organization_id, s.branch_id,
        array['owner','admin','hr','manager','staff']
      )
  )
);
