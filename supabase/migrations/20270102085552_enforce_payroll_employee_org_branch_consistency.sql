create or replace function private.set_hris_branch_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_branch uuid;
  v_employee_org uuid;
  v_run_org uuid;
begin
  select e.branch_id, e.organization_id
    into v_branch, v_employee_org
    from public.employees e
   where e.id = new.employee_id;
  if not found then
    raise exception 'Employee not found';
  end if;
  if tg_table_name = 'payroll_items' then
    select r.organization_id into v_run_org
      from public.payroll_runs r
     where r.id = new.payroll_run_id;
    if not found or v_run_org is distinct from v_employee_org then
      raise exception 'Payroll run and employee must belong to the same organization';
    end if;
  elsif v_employee_org is distinct from new.organization_id then
    raise exception 'Employee is outside organization';
  end if;
  if new.branch_id is not null and new.branch_id is distinct from v_branch then
    raise exception 'HRIS branch must match employee branch';
  end if;
  new.branch_id := v_branch;
  return new;
end;
$function$;
drop trigger if exists attendance_branch_snapshot on public.attendance_records;
create trigger attendance_branch_snapshot
before insert or update of employee_id, organization_id, branch_id
on public.attendance_records
for each row execute function private.set_hris_branch_snapshot();
drop trigger if exists leave_branch_snapshot on public.leave_requests;
create trigger leave_branch_snapshot
before insert or update of employee_id, organization_id, branch_id
on public.leave_requests
for each row execute function private.set_hris_branch_snapshot();
drop trigger if exists payroll_item_branch_snapshot on public.payroll_items;
create trigger payroll_item_branch_snapshot
before insert or update of employee_id, payroll_run_id, branch_id
on public.payroll_items
for each row execute function private.set_hris_branch_snapshot();