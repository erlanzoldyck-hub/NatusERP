-- Repair two audited RPC/trigger defects found during DEV rollback-only QA.
-- Sales uses sold_at (not created_at); payroll_items.net_amount is GENERATED ALWAYS.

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
      coalesce(new.sold_at, now())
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

create or replace function public.create_payroll_run(
  p_organization_id uuid,
  p_period_start date,
  p_period_end date,
  p_items jsonb
)
returns table(payroll_run_id uuid, total_amount numeric)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  run_id uuid;
  total numeric;
  inserted_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then
    raise exception 'Invalid payroll period';
  end if;
  if jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 500 then
    raise exception 'Payroll requires 1-500 items';
  end if;
  if not private.has_org_role(p_organization_id,array['owner','admin','hr']) then
    raise exception 'Not authorized';
  end if;

  insert into public.payroll_runs(organization_id,period_start,period_end,status,total_amount)
  values(p_organization_id,p_period_start,p_period_end,'draft',0)
  returning id into run_id;

  -- net_amount is GENERATED ALWAYS from base_salary + additions - deductions.
  insert into public.payroll_items(
    payroll_run_id,
    employee_id,
    base_salary,
    additions,
    deductions,
    bpjs_health_employee,
    bpjs_employment_employee,
    pph21,
    other_deductions,
    employer_contributions
  )
  select
    run_id,
    e.id,
    e.base_salary,
    e.fixed_allowance + coalesce((x->>'additions')::numeric,0),
    coalesce((x->>'bpjs_health_employee')::numeric,0)
      + coalesce((x->>'bpjs_employment_employee')::numeric,0)
      + coalesce((x->>'pph21')::numeric,0)
      + coalesce((x->>'other_deductions')::numeric,0),
    coalesce((x->>'bpjs_health_employee')::numeric,0),
    coalesce((x->>'bpjs_employment_employee')::numeric,0),
    coalesce((x->>'pph21')::numeric,0),
    coalesce((x->>'other_deductions')::numeric,0),
    coalesce((x->>'employer_contributions')::numeric,0)
  from jsonb_array_elements(p_items) x
  join public.employees e
    on e.id=(x->>'employee_id')::uuid
   and e.organization_id=p_organization_id
   and e.employment_status in ('active','contract')
  where coalesce((x->>'additions')::numeric,0) >= 0
    and coalesce((x->>'bpjs_health_employee')::numeric,0) >= 0
    and coalesce((x->>'bpjs_employment_employee')::numeric,0) >= 0
    and coalesce((x->>'pph21')::numeric,0) >= 0
    and coalesce((x->>'other_deductions')::numeric,0) >= 0
    and coalesce((x->>'employer_contributions')::numeric,0) >= 0
    and e.base_salary + e.fixed_allowance + coalesce((x->>'additions')::numeric,0)
      >= coalesce((x->>'bpjs_health_employee')::numeric,0)
       + coalesce((x->>'bpjs_employment_employee')::numeric,0)
       + coalesce((x->>'pph21')::numeric,0)
       + coalesce((x->>'other_deductions')::numeric,0);

  get diagnostics inserted_count = row_count;
  if inserted_count <> jsonb_array_length(p_items) then
    raise exception 'Invalid or duplicate employee payroll item';
  end if;

  select coalesce(sum(pi.net_amount),0)
    into total
  from public.payroll_items pi
  where pi.payroll_run_id = run_id;

  update public.payroll_runs
  set total_amount = total
  where id = run_id;

  return query select run_id,total;
end;
$function$;

revoke all on function public.create_payroll_run(uuid,date,date,jsonb) from public,anon;
grant execute on function public.create_payroll_run(uuid,date,date,jsonb) to authenticated;

comment on function private.write_sales_audit() is
  'Writes sales audit events using sales.sold_at for creation timestamps.';
comment on function public.create_payroll_run(uuid,date,date,jsonb) is
  'Creates payroll runs with generated net_amount and qualified payroll totals.';
