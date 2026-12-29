-- Enforce payroll lifecycle transitions at the database boundary.
-- Applied to nts-flow-v2 as migration 202612291635xx (see migration history).
create or replace function private.guard_payroll_run_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  is_privileged boolean;
begin
  is_privileged := private.has_org_role(old.organization_id, array['owner','admin']);

  if new.id is distinct from old.id
     or new.organization_id is distinct from old.organization_id
     or (new.period_start is distinct from old.period_start and old.status <> 'draft')
     or (new.period_end is distinct from old.period_end and old.status <> 'draft')
     or new.created_at is distinct from old.created_at then
    raise exception 'Payroll identity and closed-period data are immutable';
  end if;

  if old.status <> 'draft' and not is_privileged then
    raise exception 'Only owner or admin can modify a payroll after approval';
  end if;

  if new.status is distinct from old.status then
    if not is_privileged then
      raise exception 'Only owner or admin can change payroll status';
    end if;
    if not (
      (old.status = 'draft' and new.status = 'approved')
      or (old.status = 'approved' and new.status = 'paid')
    ) then
      raise exception 'Invalid payroll status transition';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists payroll_run_guard_update on public.payroll_runs;
create trigger payroll_run_guard_update
before update on public.payroll_runs
for each row execute function private.guard_payroll_run_update();

create index if not exists idx_payroll_items_run_employee
on public.payroll_items(payroll_run_id, employee_id);
