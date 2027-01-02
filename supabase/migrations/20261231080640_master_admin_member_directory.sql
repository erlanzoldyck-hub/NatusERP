-- Secure, paginated Master Admin member directory for NatusERP DEV.
-- Privileged reads remain in private; public RPCs are SECURITY INVOKER wrappers.

create or replace function private.master_admin_dashboard_users(
  p_search text default null,
  p_status text default 'all',
  p_limit integer default 10,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  full_name text,
  email text,
  organization_name text,
  member_role text,
  membership_status text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_search text := nullif(left(btrim(coalesce(p_search, '')), 120), '');
  v_status text := lower(btrim(coalesce(p_status, 'all')));
  v_limit integer := least(greatest(coalesce(p_limit, 10), 1), 100);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 10000000);
begin
  if (select auth.uid()) is null or not private.is_master_admin() then
    raise exception 'Not authorized for Master Admin directory';
  end if;
  if v_status not in ('all', 'active', 'invited', 'suspended', 'no_org') then
    raise exception 'Invalid member status filter';
  end if;

  return query
  select
    u.id,
    coalesce(nullif(btrim(pr.full_name), ''), nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), ''),
    coalesce(u.email, ''),
    o.name,
    om.role,
    coalesce(om.status, 'no_org'),
    coalesce(om.created_at, u.created_at)
  from auth.users u
  left join public.profiles pr on pr.id = u.id
  left join public.organization_members om on om.user_id = u.id
  left join public.organizations o on o.id = om.organization_id
  where
    (v_status = 'all'
      or (v_status = 'no_org' and om.id is null)
      or (v_status <> 'no_org' and om.status = v_status))
    and (
      v_search is null
      or coalesce(u.email, '') ilike '%' || v_search || '%'
      or coalesce(pr.full_name, '') ilike '%' || v_search || '%'
      or coalesce(u.raw_user_meta_data ->> 'full_name', '') ilike '%' || v_search || '%'
      or coalesce(o.name, '') ilike '%' || v_search || '%'
      or u.id::text ilike '%' || v_search || '%'
    )
  order by coalesce(om.created_at, u.created_at) desc, u.id, om.id
  limit v_limit offset v_offset;
end;
$function$;

revoke all on function private.master_admin_dashboard_users(text, text, integer, integer) from public, anon;
grant execute on function private.master_admin_dashboard_users(text, text, integer, integer) to authenticated;

create or replace function private.master_admin_dashboard_user_count(
  p_search text default null,
  p_status text default 'all'
)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_search text := nullif(left(btrim(coalesce(p_search, '')), 120), '');
  v_status text := lower(btrim(coalesce(p_status, 'all')));
  v_count bigint;
begin
  if (select auth.uid()) is null or not private.is_master_admin() then
    raise exception 'Not authorized for Master Admin directory count';
  end if;
  if v_status not in ('all', 'active', 'invited', 'suspended', 'no_org') then
    raise exception 'Invalid member status filter';
  end if;

  select count(*)
  into v_count
  from auth.users u
  left join public.profiles pr on pr.id = u.id
  left join public.organization_members om on om.user_id = u.id
  left join public.organizations o on o.id = om.organization_id
  where
    (v_status = 'all'
      or (v_status = 'no_org' and om.id is null)
      or (v_status <> 'no_org' and om.status = v_status))
    and (
      v_search is null
      or coalesce(u.email, '') ilike '%' || v_search || '%'
      or coalesce(pr.full_name, '') ilike '%' || v_search || '%'
      or coalesce(u.raw_user_meta_data ->> 'full_name', '') ilike '%' || v_search || '%'
      or coalesce(o.name, '') ilike '%' || v_search || '%'
      or u.id::text ilike '%' || v_search || '%'
    );
  return v_count;
end;
$function$;

revoke all on function private.master_admin_dashboard_user_count(text, text) from public, anon;
grant execute on function private.master_admin_dashboard_user_count(text, text) to authenticated;

create or replace function public.master_admin_dashboard_users(
  p_search text default null,
  p_status text default 'all',
  p_limit integer default 10,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  full_name text,
  email text,
  organization_name text,
  member_role text,
  membership_status text,
  joined_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select * from private.master_admin_dashboard_users(p_search, p_status, p_limit, p_offset);
$function$;

revoke all on function public.master_admin_dashboard_users(text, text, integer, integer) from public, anon;
grant execute on function public.master_admin_dashboard_users(text, text, integer, integer) to authenticated;

create or replace function public.master_admin_dashboard_user_count()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $function$
  select private.master_admin_dashboard_user_count(null, 'all');
$function$;

revoke all on function public.master_admin_dashboard_user_count() from public, anon;
grant execute on function public.master_admin_dashboard_user_count() to authenticated;
