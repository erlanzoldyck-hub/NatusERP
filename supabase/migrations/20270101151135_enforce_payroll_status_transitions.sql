-- Enforce payroll approval transitions at the database boundary.
-- HR may prepare and review draft payrolls, but only Owner/Admin can approve or mark paid.
create or replace function private.enforce_payroll_status_transition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status then
    if not private.has_org_role(old.organization_id, array['owner','admin']) then
      raise exception 'Not authorized to change payroll status';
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

revoke all on function private.enforce_payroll_status_transition() from public, anon, authenticated;

drop trigger if exists payroll_status_transition_guard on public.payroll_runs;
create trigger payroll_status_transition_guard
before update of status on public.payroll_runs
for each row
execute function private.enforce_payroll_status_transition();
