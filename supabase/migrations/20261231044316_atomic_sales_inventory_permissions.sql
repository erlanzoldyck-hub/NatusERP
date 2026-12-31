-- Atomic sales/inventory boundary hardening.
-- Sales, sale items and stock movements must only be written by audited RPCs.
-- This migration is source-only until reviewed and applied to DEV.

drop policy if exists organizations_insert on public.organizations;
create policy organizations_insert
on public.organizations
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and coalesce((select auth.jwt() -> 'app_metadata' ->> 'account_type'), '') <> 'employee'
);

drop policy if exists sales_insert_operator on public.sales;
drop policy if exists sales_update_manager on public.sales;
drop policy if exists sale_items_insert_operator on public.sale_items;
drop policy if exists sale_items_update_manager on public.sale_items;
drop policy if exists stock_movements_insert_operator on public.stock_movements;

revoke insert, update, delete on public.sales from authenticated;
revoke insert, update, delete on public.sale_items from authenticated;
revoke insert, update, delete on public.stock_movements from authenticated;
grant select on public.sales to authenticated;
grant select on public.sale_items to authenticated;
grant select on public.stock_movements to authenticated;

-- Product stock is an immutable ledger balance: only SECURITY DEFINER stock/sales RPCs may change it.
revoke insert, update, delete on public.products from authenticated;
grant insert (organization_id, sku, name, unit, purchase_price, selling_price, min_stock_qty)
  on public.products to authenticated;
grant update (sku, name, unit, purchase_price, selling_price, min_stock_qty, is_active)
  on public.products to authenticated;
grant select on public.products to authenticated;

create or replace function public.create_sale(
  p_organization_id uuid,
  p_items jsonb,
  p_payment_method text,
  p_note text default null
)
returns table(sale_id uuid, receipt_number text, total_amount numeric)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_sale_id uuid;
  v_receipt text;
  v_total numeric(14,2);
  v_count integer;
  v_item record;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not private.has_org_role(p_organization_id, array['owner','admin','manager','staff']) then
    raise exception 'Not authorized for this organization';
  end if;
  if p_payment_method is null or p_payment_method not in ('cash','transfer','qris','other') then
    raise exception 'Invalid payment method';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Items must be an array'; end if;
  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 50 then raise exception 'Transaction must contain 1 to 50 items'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    where product_id is null or quantity is null or quantity <= 0 or quantity > 1000000
  ) then raise exception 'Invalid product or quantity'; end if;
  if (
    select count(distinct x.product_id)
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
  ) <> v_count then
    raise exception 'Duplicate products are not allowed';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    left join public.products p
      on p.id = x.product_id
     and p.organization_id = p_organization_id
     and p.is_active = true
    where p.id is null
  ) then raise exception 'Product is inactive or outside organization'; end if;

  -- Lock all products in a deterministic order to prevent overselling and deadlocks.
  perform p.id
  from public.products p
  join jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    on x.product_id = p.id
  where p.organization_id = p_organization_id
    and p.is_active = true
  order by p.id
  for update of p;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    join public.products p
      on p.id = x.product_id
     and p.organization_id = p_organization_id
     and p.is_active = true
    where p.stock_qty < x.quantity
  ) then raise exception 'Insufficient stock'; end if;

  select round(sum(round(x.quantity * p.selling_price, 2)), 2)
    into v_total
  from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
  join public.products p
    on p.id = x.product_id
   and p.organization_id = p_organization_id
   and p.is_active = true;

  if v_total is null or v_total <= 0 or v_total > 999999999999.99 then
    raise exception 'Invalid transaction total';
  end if;

  v_receipt := 'NS-' || to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSMS')
    || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.sales (
    organization_id, receipt_number, total_amount, payment_method, note, created_by, status
  ) values (
    p_organization_id, v_receipt, v_total, p_payment_method,
    nullif(left(btrim(coalesce(p_note,'')),500),''), v_user, 'posted'
  )
  returning id into v_sale_id;

  insert into public.sale_items (sale_id, product_id, item_name, quantity, unit_price)
  select v_sale_id, p.id, p.name, x.quantity, p.selling_price
  from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
  join public.products p
    on p.id = x.product_id
   and p.organization_id = p_organization_id
   and p.is_active = true;

  -- Every sale deducts stock and appends an immutable OUT movement in this transaction.
  for v_item in
    select x.product_id, x.quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    order by x.product_id
  loop
    perform public.record_stock_movement(
      p_organization_id, v_item.product_id, 'out', v_item.quantity,
      'Sale ' || v_receipt
    );
  end loop;

  return query select v_sale_id, v_receipt, v_total;
end;
$function$;

create or replace function public.void_sale(p_sale_id uuid, p_reason text)
returns table(sale_id uuid, status text, voided_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_sale public.sales%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 or length(btrim(p_reason)) > 500 then
    raise exception 'Void reason must contain 5 to 500 characters';
  end if;

  select * into v_sale
  from public.sales s
  where s.id = p_sale_id
  for update;
  if not found then raise exception 'Sale not found'; end if;
  if not private.has_org_role(v_sale.organization_id, array['owner','admin','manager']) then
    raise exception 'Not authorized to void this sale';
  end if;
  if v_sale.status <> 'posted' then raise exception 'Sale is already void'; end if;

  -- Lock products in stable order, then restore the exact sold quantities.
  perform p.id
  from public.products p
  join public.sale_items si on si.product_id = p.id
  where si.sale_id = p_sale_id
    and p.organization_id = v_sale.organization_id
  order by p.id
  for update of p;

  update public.products p
  set stock_qty = p.stock_qty + si.quantity
  from public.sale_items si
  where si.sale_id = p_sale_id
    and p.id = si.product_id
    and p.organization_id = v_sale.organization_id;

  insert into public.stock_movements (
    organization_id, product_id, movement_type, quantity, note, created_by
  )
  select
    v_sale.organization_id, si.product_id, 'in', si.quantity,
    'Void sale ' || v_sale.receipt_number, v_user
  from public.sale_items si
  where si.sale_id = p_sale_id;

  perform set_config('natuserp.void_rpc', 'on', true);
  update public.sales
  set status = 'void', voided_at = v_now, voided_by = v_user, void_reason = btrim(p_reason)
  where id = p_sale_id;

  return query select p_sale_id, 'void'::text, v_now;
end;
$function$;

revoke all on function public.create_sale(uuid,jsonb,text,text) from public, anon;
grant execute on function public.create_sale(uuid,jsonb,text,text) to authenticated;
revoke all on function public.void_sale(uuid,text) from public, anon;
grant execute on function public.void_sale(uuid,text) to authenticated;

comment on function public.create_sale(uuid,jsonb,text,text) is
  'Atomic sale creation: locks products, records sale/items, deducts stock, and writes immutable OUT movements.';
comment on function public.void_sale(uuid,text) is
  'Atomic sale void: restores sold stock, writes immutable IN movements, and records audited void metadata.';
