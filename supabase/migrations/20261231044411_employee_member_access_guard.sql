-- Prevent internal employee accounts from inheriting broad member/staff RLS access.
-- Employees use narrowly scoped SECURITY DEFINER self-service RPCs until job-based RBAC is implemented.
-- Source-only; review and apply deliberately after the employee identity migration.

create or replace function private.has_org_role(target_org uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    coalesce((select auth.jwt() -> 'app_metadata' ->> 'account_type'), '') <> 'employee'
    and exists (
      select 1
      from public.organization_members m
      where m.organization_id = target_org
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.role = any(allowed_roles)
    );
$function$;

create or replace function private.is_org_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    coalesce((select auth.jwt() -> 'app_metadata' ->> 'account_type'), '') <> 'employee'
    and exists (
      select 1
      from public.organization_members m
      where m.organization_id = target_org
        and m.user_id = (select auth.uid())
        and m.status = 'active'
    );
$function$;

revoke all on function private.has_org_role(uuid, text[]) from public, anon;
grant execute on function private.has_org_role(uuid, text[]) to authenticated;

revoke all on function private.is_org_member(uuid) from public, anon;
grant execute on function private.is_org_member(uuid) to authenticated;

comment on function private.has_org_role(uuid, text[]) is
  'Organization role guard for member accounts. Internal employee accounts are denied until job-based RBAC is enabled.';
comment on function private.is_org_member(uuid) is
  'Organization membership guard for member accounts. Internal employee accounts use dedicated self-service RPCs only.';
