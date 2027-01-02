begin;
create or replace function private.record_stock_movement(p_organization_id uuid,p_product_id uuid,p_movement_type text,p_quantity numeric,p_note text default null)
returns table(movement_id uuid,resulting_stock numeric)
language plpgsql security definer set search_path='' as $$
declare v_stock numeric; v_next numeric; v_id uuid; v_branch uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_movement_type not in ('in','out','adjustment') then raise exception 'Invalid movement type'; end if;
 if p_quantity is null or p_quantity<=0 or p_quantity>100000000 then raise exception 'Invalid quantity'; end if;
 select branch_id,stock_qty into v_branch,v_stock from public.products where id=p_product_id and organization_id=p_organization_id and is_active=true for update;
 if not found then raise exception 'Product not found or inactive'; end if;
 if not private.has_branch_access(p_organization_id,v_branch,array['owner','admin','manager','staff']) then raise exception 'Not authorized for this branch'; end if;
 if p_movement_type='adjustment' and not private.has_branch_access(p_organization_id,v_branch,array['owner','admin','manager']) then raise exception 'Only Owner, Admin, or assigned Manager can adjust stock'; end if;
 v_next:=case when p_movement_type='in' then v_stock+p_quantity when p_movement_type='out' then v_stock-p_quantity else p_quantity end;
 if v_next<0 then raise exception 'Insufficient stock'; end if;
 update public.products set stock_qty=v_next where id=p_product_id and organization_id=p_organization_id;
 insert into public.stock_movements(organization_id,branch_id,product_id,movement_type,quantity,note,created_by)
 values(p_organization_id,v_branch,p_product_id,p_movement_type,p_quantity,nullif(left(trim(coalesce(p_note,'')),500),''),auth.uid()) returning id into v_id;
 return query select v_id,v_next;
end; $$;
create or replace function public.record_stock_movement(p_organization_id uuid,p_product_id uuid,p_movement_type text,p_quantity numeric,p_note text default null)
returns table(movement_id uuid,resulting_stock numeric) language sql set search_path='' as $$
 select * from private.record_stock_movement(p_organization_id,p_product_id,p_movement_type,p_quantity,p_note); $$;
create or replace function public.create_sale(p_organization_id uuid,p_branch_id uuid,p_items jsonb,p_payment_method text,p_note text default null)
returns table(sale_id uuid,receipt_number text,total_amount numeric)
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid()); v_sale uuid; v_receipt text; v_total numeric(14,2); v_count integer; v_item record;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if not private.has_branch_access(p_organization_id,p_branch_id,array['owner','admin','manager','staff']) then raise exception 'Not authorized for this branch'; end if;
 if p_payment_method not in ('cash','transfer','qris','other') then raise exception 'Invalid payment method'; end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Items must be an array'; end if;
 v_count:=jsonb_array_length(p_items); if v_count<1 or v_count>50 then raise exception 'Transaction must contain 1 to 50 items'; end if;
 if exists(select 1 from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric) where product_id is null or quantity is null or quantity<=0 or quantity>1000000) then raise exception 'Invalid product or quantity'; end if;
 if (select count(distinct x.product_id) from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric))<>v_count then raise exception 'Duplicate products are not allowed'; end if;
 if exists(select 1 from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
  left join public.products p on p.id=x.product_id and p.organization_id=p_organization_id and p.branch_id=p_branch_id and p.is_active
  where p.id is null) then raise exception 'Product is inactive or outside branch'; end if;
 perform p.id from public.products p join jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric) on x.product_id=p.id
 where p.organization_id=p_organization_id and p.branch_id=p_branch_id and p.is_active order by p.id for update of p;
 if exists(select 1 from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
 join public.products p on p.id=x.product_id and p.organization_id=p_organization_id and p.branch_id=p_branch_id and p.is_active where p.stock_qty<x.quantity) then raise exception 'Insufficient stock'; end if;
 select round(sum(round(x.quantity*p.selling_price,2)),2) into v_total from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
 join public.products p on p.id=x.product_id and p.organization_id=p_organization_id and p.branch_id=p_branch_id and p.is_active;
 if v_total is null or v_total<=0 or v_total>999999999999.99 then raise exception 'Invalid transaction total'; end if;
 v_receipt:='NS-'||to_char(clock_timestamp() at time zone 'UTC','YYYYMMDDHH24MISSMS')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.sales(organization_id,branch_id,receipt_number,total_amount,payment_method,note,created_by,status)
 values(p_organization_id,p_branch_id,v_receipt,v_total,p_payment_method,nullif(left(btrim(coalesce(p_note,'')),500),''),v_user,'posted') returning id into v_sale;
 insert into public.sale_items(sale_id,product_id,item_name,quantity,unit_price)
 select v_sale,p.id,p.name,x.quantity,p.selling_price from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
 join public.products p on p.id=x.product_id and p.organization_id=p_organization_id and p.branch_id=p_branch_id and p.is_active;
 for v_item in select x.product_id,x.quantity from jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric) order by x.product_id loop
  perform public.record_stock_movement(p_organization_id,v_item.product_id,'out',v_item.quantity,'Sale '||v_receipt);
 end loop;
 return query select v_sale,v_receipt,v_total;
end; $$;
revoke all on function public.create_sale(uuid,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.create_sale(uuid,uuid,jsonb,text,text) from public,anon;
grant execute on function public.create_sale(uuid,uuid,jsonb,text,text) to authenticated;
create or replace function public.void_sale(p_sale_id uuid,p_reason text)
returns table(sale_id uuid,status text,voided_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=(select auth.uid()); v_sale public.sales%rowtype; v_now timestamptz:=clock_timestamp();
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if length(btrim(coalesce(p_reason,'')))<5 or length(btrim(p_reason))>500 then raise exception 'Void reason must contain 5 to 500 characters'; end if;
 select * into v_sale from public.sales where id=p_sale_id for update;
 if not found then raise exception 'Sale not found'; end if;
 if not private.has_branch_access(v_sale.organization_id,v_sale.branch_id,array['owner','admin','manager']) then raise exception 'Not authorized to void this branch sale'; end if;
 if v_sale.status<>'posted' then raise exception 'Sale is already void'; end if;
 perform p.id from public.products p join public.sale_items si on si.product_id=p.id
 where si.sale_id=p_sale_id and p.organization_id=v_sale.organization_id and p.branch_id=v_sale.branch_id order by p.id for update of p;
 update public.products p set stock_qty=p.stock_qty+si.quantity from public.sale_items si
 where si.sale_id=p_sale_id and p.id=si.product_id and p.organization_id=v_sale.organization_id and p.branch_id=v_sale.branch_id;
 insert into public.stock_movements(organization_id,branch_id,product_id,movement_type,quantity,note,created_by)
 select v_sale.organization_id,v_sale.branch_id,si.product_id,'in',si.quantity,'Void sale '||v_sale.receipt_number,v_user
 from public.sale_items si where si.sale_id=p_sale_id;
 perform set_config('natuserp.void_rpc','on',true);
 update public.sales set status='void',voided_at=v_now,voided_by=v_user,void_reason=btrim(p_reason) where id=p_sale_id;
 return query select p_sale_id,'void'::text,v_now;
end; $$;
revoke all on function public.void_sale(uuid,text) from public,anon;
grant execute on function public.void_sale(uuid,text) to authenticated;
commit;