-- Defense in depth: anonymous API clients must not have table-level privileges.
revoke all privileges on all tables in schema public from anon;
revoke all privileges on all sequences in schema public from anon;

-- Reject NULL/scalar payloads and duplicate employee IDs before creating a payroll run.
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
  item_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_period_start is null or p_period_end is null or p_period_end < p_period_start then
    raise exception 'Invalid payroll period';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Payroll items must be a JSON array';
  end if;
  item_count := jsonb_array_length(p_items);
  if item_count < 1 or item_count > 500 then
    raise exception 'Payroll requires 1-500 items';
  end if;
  if not private.has_org_role(p_organization_id,array['owner','admin','hr']) then
    raise exception 'Not authorized';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_items) x
    group by (x->>'employee_id')::uuid
    having count(*) > 1
  ) then
    raise exception 'Duplicate employee payroll item';
  end if;

  insert into public.payroll_runs(organization_id,period_start,period_end,status,total_amount)
  values(p_organization_id,p_period_start,p_period_end,'draft',0)
  returning id into run_id;

  insert into public.payroll_items(
    payroll_run_id, employee_id, base_salary, additions, deductions,
    bpjs_health_employee, bpjs_employment_employee, pph21,
    other_deductions, employer_contributions
  )
  select
    run_id, e.id, e.base_salary,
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
  if inserted_count is distinct from item_count then
    raise exception 'Invalid employee payroll item';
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
