create or replace function private.has_org_role(target_org uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(allowed_roles)
  );
$function$;

revoke all on function private.has_org_role(uuid,text[]) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.has_org_role(uuid,text[]) to authenticated;

drop policy if exists sales_tenant_all on public.sales;
drop policy if exists sales_select_member on public.sales;
drop policy if exists sales_insert_operator on public.sales;
drop policy if exists sales_update_manager on public.sales;
create policy sales_select_member on public.sales
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','staff','hr']));
create policy sales_insert_operator on public.sales
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and status = 'posted'
  and voided_at is null
  and voided_by is null
  and void_reason is null
  and private.has_org_role(organization_id, array['owner','admin','manager','staff'])
);
create policy sales_update_manager on public.sales
for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager']))
with check (private.has_org_role(organization_id, array['owner','admin','manager']));

drop policy if exists sale_items_tenant_all on public.sale_items;
drop policy if exists sale_items_select_member on public.sale_items;
drop policy if exists sale_items_insert_operator on public.sale_items;
drop policy if exists sale_items_update_manager on public.sale_items;
create policy sale_items_select_member on public.sale_items
for select to authenticated
using (
  exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and private.has_org_role(s.organization_id, array['owner','admin','manager','staff','hr'])
  )
);
create policy sale_items_insert_operator on public.sale_items
for insert to authenticated
with check (
  exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and s.status = 'posted'
      and private.has_org_role(s.organization_id, array['owner','admin','manager','staff'])
  )
);
create policy sale_items_update_manager on public.sale_items
for update to authenticated
using (
  exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and s.status = 'posted'
      and private.has_org_role(s.organization_id, array['owner','admin','manager'])
  )
)
with check (
  exists (
    select 1 from public.sales s
    where s.id = sale_items.sale_id
      and s.status = 'posted'
      and private.has_org_role(s.organization_id, array['owner','admin','manager'])
  )
);

drop policy if exists sales_audit_select_member on public.sales_audit_log;
create policy sales_audit_select_member on public.sales_audit_log
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','staff','hr']));

create or replace function public.create_sale(
  p_organization_id uuid, p_items jsonb, p_payment_method text, p_note text default null
)
returns table(sale_id uuid, receipt_number text, total_amount numeric)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_sale_id uuid;
  v_receipt text;
  v_total numeric(14,2);
  v_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not private.has_org_role(p_organization_id, array['owner','admin','manager','staff']) then
    raise exception 'Not authorized for this organization';
  end if;
  if p_payment_method not in ('cash','transfer','qris','other') then
    raise exception 'Invalid payment method';
  end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'Items must be an array'; end if;
  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 50 then raise exception 'Transaction must contain 1 to 50 items'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    where product_id is null or quantity is null or quantity <= 0 or quantity > 1000000
  ) then raise exception 'Invalid product or quantity'; end if;
  if (select count(distinct x.product_id) from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)) <> v_count then
    raise exception 'Duplicate products are not allowed';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
    left join public.products p on p.id = x.product_id and p.organization_id = p_organization_id and p.is_active = true
    where p.id is null
  ) then raise exception 'Product is inactive or outside organization'; end if;
  select round(sum(round(x.quantity * p.selling_price, 2)), 2) into v_total
  from jsonb_to_recordset(p_items) as x(product_id uuid, quantity numeric)
  join public.products p on p.id = x.product_id and p.organization_id = p_organization_id and p.is_active = true;
  if v_total is null or v_total <= 0 or v_total > 999999999999.99 then raise exception 'Invalid transaction total'; end if;
  v_receipt := 'NS-' || to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDDHH24MISSMS')
    || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.sales (organization_id,receipt_number,total_amount,payment_method,note,created_by,status)
  values (p_organization_id,v_receipt,v_total,p_payment_method,nullif(left(btrim(coalesce(p_note,'')),500),''),v_user,'posted')
  returning id into v_sale_id;
  insert into public.sale_items (sale_id,product_id,item_name,quantity,unit_price)
  select v_sale_id,p.id,p.name,x.quantity,p.selling_price
  from jsonb_to_recordset(p_items) as x(product_id uuid,quantity numeric)
  join public.products p on p.id=x.product_id and p.organization_id=p_organization_id and p.is_active=true;
  return query select v_sale_id,v_receipt,v_total;
end;
$function$;

create or replace function public.void_sale(p_sale_id uuid, p_reason text)
returns table(sale_id uuid, status text, voided_at timestamptz)
language plpgsql
security invoker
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
  select * into v_sale from public.sales s where s.id=p_sale_id for update;
  if not found then raise exception 'Sale not found'; end if;
  if not private.has_org_role(v_sale.organization_id,array['owner','admin','manager']) then
    raise exception 'Not authorized to void this sale';
  end if;
  if v_sale.status <> 'posted' then raise exception 'Sale is already void'; end if;
  perform set_config('natuserp.void_rpc','on',true);
  update public.sales set status='void',voided_at=v_now,voided_by=v_user,void_reason=btrim(p_reason)
  where id=p_sale_id;
  return query select p_sale_id,'void'::text,v_now;
end;
$function$;

revoke all on function public.create_sale(uuid,jsonb,text,text) from public,anon;
grant execute on function public.create_sale(uuid,jsonb,text,text) to authenticated;
revoke all on function public.void_sale(uuid,text) from public,anon;
grant execute on function public.void_sale(uuid,text) to authenticated;
