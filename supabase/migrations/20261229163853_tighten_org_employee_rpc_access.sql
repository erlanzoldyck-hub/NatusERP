-- Tighten organization administration, employee salary visibility, and RPC exposure.
drop policy if exists organizations_update on public.organizations;
create policy organizations_update_owner_admin
on public.organizations
for update to authenticated
using (private.has_org_role(id, array['owner','admin']))
with check (private.has_org_role(id, array['owner','admin']));

drop policy if exists employees_select_hr_team on public.employees;
create policy employees_select_hr_team
on public.employees
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','hr']));

revoke all on function public.create_sale(uuid, jsonb, text, text) from anon;
grant execute on function public.create_sale(uuid, jsonb, text, text) to authenticated;
revoke all on function public.void_sale(uuid, text) from anon;
grant execute on function public.void_sale(uuid, text) to authenticated;
