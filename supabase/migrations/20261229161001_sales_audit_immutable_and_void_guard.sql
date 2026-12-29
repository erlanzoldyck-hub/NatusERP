create or replace function private.guard_sales_void_update()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status then
    if old.status <> 'posted' or new.status <> 'void'
      or coalesce(current_setting('natuserp.void_rpc', true), '') <> 'on' then
      raise exception 'Sales status can only be changed by the audited void operation';
    end if;
    if new.voided_at is null or new.voided_by is distinct from (select auth.uid())
      or length(btrim(coalesce(new.void_reason,''))) < 5 then
      raise exception 'Invalid void metadata';
    end if;
    if new.organization_id is distinct from old.organization_id
      or new.receipt_number is distinct from old.receipt_number
      or new.total_amount is distinct from old.total_amount
      or new.payment_method is distinct from old.payment_method
      or new.created_by is distinct from old.created_by then
      raise exception 'Voiding cannot modify transaction identity or amounts';
    end if;
  end if;
  return new;
end;
$function$;

create or replace function private.write_sales_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.sales_audit_log (
      organization_id, sale_id, actor_id, action, after_state, created_at
    ) values (
      new.organization_id, new.id, coalesce(v_actor,new.created_by), 'created',
      jsonb_build_object('status',new.status,'receipt_number',new.receipt_number,'total_amount',new.total_amount),
      coalesce(new.created_at, now())
    );
    return new;
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status and new.status = 'void' then
    insert into public.sales_audit_log (
      organization_id, sale_id, actor_id, action, reason, before_state, after_state, created_at
    ) values (
      new.organization_id, new.id, coalesce(v_actor,new.voided_by), 'voided', new.void_reason,
      jsonb_build_object('status',old.status,'total_amount',old.total_amount,'receipt_number',old.receipt_number),
      jsonb_build_object('status',new.status,'voided_at',new.voided_at,'voided_by',new.voided_by,'void_reason',new.void_reason),
      new.voided_at
    );
    return new;
  end if;
  return new;
end;
$function$;

drop trigger if exists sales_guard_void_update on public.sales;
create trigger sales_guard_void_update
before update on public.sales
for each row execute function private.guard_sales_void_update();

drop trigger if exists sales_write_audit on public.sales;
create trigger sales_write_audit
after insert or update on public.sales
for each row execute function private.write_sales_audit();
