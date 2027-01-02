begin;
create or replace function private.set_hris_branch_snapshot()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_branch uuid; v_org uuid;
begin
 if tg_table_name='payroll_items' then
  select e.branch_id,e.organization_id into v_branch,v_org from public.employees e where e.id=new.employee_id;
  if not found then raise exception 'Employee not found'; end if;
  if new.branch_id is null then new.branch_id:=v_branch; end if;
  return new;
 end if;
 select e.branch_id,e.organization_id into v_branch,v_org from public.employees e where e.id=new.employee_id;
 if not found or v_org<>new.organization_id then raise exception 'Employee is outside organization'; end if;
 if new.branch_id is null then new.branch_id:=v_branch; end if;
 if new.branch_id is distinct from v_branch then raise exception 'HRIS branch must match employee branch'; end if;
 return new;
end; $$;
drop trigger if exists attendance_branch_snapshot on public.attendance_records;
create trigger attendance_branch_snapshot before insert or update of employee_id,organization_id,branch_id on public.attendance_records
for each row execute function private.set_hris_branch_snapshot();
drop trigger if exists leave_branch_snapshot on public.leave_requests;
create trigger leave_branch_snapshot before insert or update of employee_id,organization_id,branch_id on public.leave_requests
for each row execute function private.set_hris_branch_snapshot();
drop trigger if exists payroll_item_branch_snapshot on public.payroll_items;
create trigger payroll_item_branch_snapshot before insert or update of employee_id,branch_id on public.payroll_items
for each row execute function private.set_hris_branch_snapshot();
commit;