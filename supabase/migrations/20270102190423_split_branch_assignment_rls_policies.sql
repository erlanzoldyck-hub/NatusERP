begin;

-- Keep SELECT authorization in branch_assignments_select only.
-- Split the former FOR ALL policy so it no longer overlaps SELECT.
drop policy if exists branch_assignments_manage on public.branch_member_assignments;

drop policy if exists branch_assignments_insert_manage on public.branch_member_assignments;
create policy branch_assignments_insert_manage
on public.branch_member_assignments
for insert to authenticated
with check (private.can_manage_branch_assignments(organization_id));

drop policy if exists branch_assignments_update_manage on public.branch_member_assignments;
create policy branch_assignments_update_manage
on public.branch_member_assignments
for update to authenticated
using (private.can_manage_branch_assignments(organization_id))
with check (private.can_manage_branch_assignments(organization_id));

drop policy if exists branch_assignments_delete_manage on public.branch_member_assignments;
create policy branch_assignments_delete_manage
on public.branch_member_assignments
for delete to authenticated
using (private.can_manage_branch_assignments(organization_id));

commit;
