begin;

-- Consolidate self-read and authorized organization member directory access
-- into one permissive SELECT policy to avoid duplicate policy evaluation.
drop policy if exists profiles_select_org_admin_members on public.profiles;
drop policy if exists profiles_select_own on public.profiles;

create policy profiles_select_own
on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1
    from public.organization_members target_member
    where target_member.user_id = profiles.id
      and target_member.status = 'active'
      and private.has_org_role(
        target_member.organization_id,
        array['owner','admin','hr']
      )
  )
);

commit;
