-- Inventory atomic movement and payroll total RPCs.
create or replace function public.record_stock_movement(p_organization_id uuid,p_product_id uuid,p_movement_type text,p_quantity numeric,p_note text default null)
returns table(movement_id uuid,resulting_stock numeric) language plpgsql security definer set search_path='' as $function$
declare current_stock numeric; next_stock numeric; new_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_movement_type not in ('in','out','adjustment') then raise exception 'Invalid movement type'; end if;
 if p_quantity is null or p_quantity<=0 or p_quantity>100000000 then raise exception 'Invalid quantity'; end if;
 if not private.has_org_role(p_organization_id,array['owner','admin','manager','staff']) then raise exception 'Not authorized'; end if;
 select stock_qty into current_stock from public.products where id=p_product_id and organization_id=p_organization_id and is_active=true for update;
 if not found then raise exception 'Product not found or inactive'; end if;
 next_stock:=case when p_movement_type='in' then current_stock+p_quantity when p_movement_type='out' then current_stock-p_quantity else p_quantity end;
 if next_stock<0 then raise exception 'Insufficient stock'; end if;
 update public.products set stock_qty=next_stock where id=p_product_id and organization_id=p_organization_id;
 insert into public.stock_movements(organization_id,product_id,movement_type,quantity,note,created_by) values(p_organization_id,p_product_id,p_movement_type,p_quantity,nullif(left(trim(coalesce(p_note,'')),500),''),auth.uid()) returning id into new_id;
 return query select new_id,next_stock;
end;$function$;
revoke all on function public.record_stock_movement(uuid,uuid,text,numeric,text) from public,anon;
grant execute on function public.record_stock_movement(uuid,uuid,text,numeric,text) to authenticated;
create or replace function public.recalculate_payroll_run(p_payroll_run_id uuid) returns numeric language plpgsql security invoker set search_path='' as $function$
declare org_id uuid; total numeric;
begin
 select organization_id into org_id from public.payroll_runs where id=p_payroll_run_id and status='draft';
 if org_id is null or not private.has_org_role(org_id,array['owner','admin','hr']) then raise exception 'Draft payroll not found or not authorized'; end if;
 select coalesce(sum(net_amount),0) into total from public.payroll_items where payroll_run_id=p_payroll_run_id;
 update public.payroll_runs set total_amount=total where id=p_payroll_run_id;
 return total;
end;$function$;
revoke all on function public.recalculate_payroll_run(uuid) from public,anon;
grant execute on function public.recalculate_payroll_run(uuid) to authenticated;
