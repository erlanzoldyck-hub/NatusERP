-- Keep privileged data access inside the private schema.
-- Public RPCs are SECURITY INVOKER wrappers; authorization remains in private helpers.
create or replace function private.master_admin_dashboard_summary()
returns table(total_users bigint, total_organizations bigint, active_memberships bigint, new_users_30d bigint)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not private.is_master_admin() then
    raise exception 'Not authorized for Master Admin dashboard';
  end if;
  return query
    select
      (select count(*) from auth.users),
      (select count(*) from public.organizations),
      (select count(*) from public.organization_members where status = 'active'),
      (select count(*) from auth.users where created_at >= now() - interval '30 days');
end;
$function$;
revoke all on function private.master_admin_dashboard_summary() from public, anon;
grant execute on function private.master_admin_dashboard_summary() to authenticated;

create or replace function public.master_admin_dashboard_summary()
returns table(total_users bigint, total_organizations bigint, active_memberships bigint, new_users_30d bigint)
language sql
stable
security invoker
set search_path = ''
as $function$
  select * from private.master_admin_dashboard_summary();
$function$;
revoke all on function public.master_admin_dashboard_summary() from public, anon;
grant execute on function public.master_admin_dashboard_summary() to authenticated;

create or replace function public.is_current_user_master_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select private.is_master_admin();
$function$;
revoke all on function public.is_current_user_master_admin() from public, anon;
grant execute on function public.is_current_user_master_admin() to authenticated;
