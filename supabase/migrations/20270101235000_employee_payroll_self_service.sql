-- Employee self-service payroll slips: only the authenticated employee's own PAID payroll.
-- Drop the prior untracked signature so the reduced return shape is applied safely.
drop function if exists public.get_my_payroll_slips();
drop function if exists private.get_my_payroll_slips();
create or replace function private.get_my_payroll_slips()
returns table (
  payroll_run_id uuid,
  period_start date,
  period_end date,
  payroll_status text,
  base_salary numeric,
  additions numeric,
  bpjs_health_employee numeric,
  bpjs_employment_employee numeric,
  pph21 numeric,
  other_deductions numeric,
  deductions numeric,
  employer_contributions numeric,
  net_amount numeric,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    r.id, r.period_start, r.period_end, r.status,
    i.base_salary, i.additions, i.bpjs_health_employee,
    i.bpjs_employment_employee, i.pph21, i.other_deductions,
    i.deductions, i.employer_contributions, i.net_amount, r.created_at
  from public.payroll_runs r
  join public.payroll_items i on i.payroll_run_id = r.id
  join public.employees e on e.id = i.employee_id
  where e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
    and e.organization_id = r.organization_id
    and r.status = 'paid'
  order by r.period_start desc, r.created_at desc;
$function$;

revoke all on function private.get_my_payroll_slips() from public, anon;
grant execute on function private.get_my_payroll_slips() to authenticated;

create or replace function public.get_my_payroll_slips()
returns table (
  payroll_run_id uuid,
  period_start date,
  period_end date,
  payroll_status text,
  total_amount numeric,
  base_salary numeric,
  additions numeric,
  bpjs_health_employee numeric,
  bpjs_employment_employee numeric,
  pph21 numeric,
  other_deductions numeric,
  deductions numeric,
  employer_contributions numeric,
  net_amount numeric,
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select * from private.get_my_payroll_slips();
$function$;

revoke all on function public.get_my_payroll_slips() from public, anon;
grant execute on function public.get_my_payroll_slips() to authenticated;
