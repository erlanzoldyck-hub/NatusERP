-- NatusERP: Master Admin member directory and marketplace connection foundation.
-- Forward-only migration. Review and apply deliberately; do not replay existing migrations.

create or replace function private.master_admin_dashboard_users(
  p_search text default null,
  p_status text default 'all',
  p_limit integer default 100,
  p_offset integer default 0
)
returns table(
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
begin
  if not private.is_master_admin() then
    raise exception 'Not authorized for Master Admin dashboard';
  end if;
  if p_status not in ('all','active','invited','suspended','no_org') then
    raise exception 'Invalid membership status';
  end if;
  return query
    select
      u.id,
      coalesce(nullif(trim(p.full_name), ''), split_part(coalesce(u.email, ''), '@', 1), 'Pengguna')::text,
      coalesce(u.email, '')::text,
      o.name::text,
      m.role::text,
      case when m.id is null then 'no_org' else m.status end::text,
      u.created_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.organization_members m on m.user_id = u.id
    left join public.organizations o on o.id = m.organization_id
    where (
      nullif(trim(p_search), '') is null
      or coalesce(p.full_name, '') ilike '%' || trim(p_search) || '%'
      or coalesce(u.email, '') ilike '%' || trim(p_search) || '%'
      or coalesce(o.name, '') ilike '%' || trim(p_search) || '%'
    )
    and (
      p_status = 'all'
      or (p_status = 'no_org' and m.id is null)
      or (p_status <> 'no_org' and m.status = p_status)
    )
    order by u.created_at desc, coalesce(o.name, '') asc
    limit least(greatest(coalesce(p_limit, 100), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$function$;
revoke all on function private.master_admin_dashboard_users(text,text,integer,integer) from public, anon;
grant execute on function private.master_admin_dashboard_users(text,text,integer,integer) to authenticated;

create or replace function public.master_admin_dashboard_users(
  p_search text default null,
  p_status text default 'all',
  p_limit integer default 100,
  p_offset integer default 0
)
returns table(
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
revoke all on function public.master_admin_dashboard_users(text,text,integer,integer) from public, anon;
grant execute on function public.master_admin_dashboard_users(text,text,integer,integer) to authenticated;

-- Store metadata is tenant-scoped. OAuth tokens never belong in this public table.
create table if not exists public.marketplace_stores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null check (provider in ('tiktok_shop','tokopedia')),
  external_store_id text not null check (char_length(trim(external_store_id)) between 1 and 160),
  store_name text not null check (char_length(trim(store_name)) between 1 and 160),
  connection_status text not null default 'pending'
    check (connection_status in ('pending','connected','expired','revoked','error')),
  granted_scopes text[] not null default '{}',
  token_expires_at timestamptz,
  connected_by uuid references auth.users(id) on delete set null,
  last_synced_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider, external_store_id)
);
create index if not exists marketplace_stores_org_provider_idx
  on public.marketplace_stores(organization_id, provider, created_at desc);
alter table public.marketplace_stores enable row level security;
revoke all on public.marketplace_stores from anon, authenticated;
grant select, insert, update, delete on public.marketplace_stores to authenticated;
create policy marketplace_stores_tenant_select
  on public.marketplace_stores for select to authenticated
  using ((select private.is_org_member(organization_id)));
create policy marketplace_stores_tenant_insert
  on public.marketplace_stores for insert to authenticated
  with check (
    (select private.is_org_member(organization_id))
    and connected_by = (select auth.uid())
    and exists (
      select 1 from public.organization_members m
      where m.organization_id = marketplace_stores.organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.role in ('owner','admin')
    )
  );
create policy marketplace_stores_tenant_update
  on public.marketplace_stores for update to authenticated
  using (
    exists (
      select 1 from public.organization_members m
      where m.organization_id = marketplace_stores.organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.role in ('owner','admin')
    )
  )
  with check (
    exists (
      select 1 from public.organization_members m
      where m.organization_id = marketplace_stores.organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.role in ('owner','admin')
    )
  );
create policy marketplace_stores_tenant_delete
  on public.marketplace_stores for delete to authenticated
  using (
    exists (
      select 1 from public.organization_members m
      where m.organization_id = marketplace_stores.organization_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.role in ('owner','admin')
    )
  );

-- Encrypted credential envelopes are server-only. Encrypt/decrypt inside trusted server code;
-- never send raw OAuth tokens to the browser or store plaintext tokens here.
create table if not exists private.marketplace_credentials (
  store_id uuid primary key references public.marketplace_stores(id) on delete cascade,
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  encryption_key_version text not null,
  updated_at timestamptz not null default now()
);
revoke all on private.marketplace_credentials from public, anon, authenticated;
grant select, insert, update, delete on private.marketplace_credentials to service_role;

-- Webhook inbox is service-role only; external_event_id is the idempotency boundary.
create table if not exists private.marketplace_webhook_inbox (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.marketplace_stores(id) on delete cascade,
  provider text not null check (provider in ('tiktok_shop','tokopedia')),
  external_event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processing_status text not null default 'received'
    check (processing_status in ('received','processing','processed','retry','dead_letter')),
  attempts integer not null default 0 check (attempts >= 0),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  last_error text,
  unique (provider, external_event_id)
);
create index if not exists marketplace_webhook_inbox_pending_idx
  on private.marketplace_webhook_inbox(processing_status, received_at);
revoke all on private.marketplace_webhook_inbox from public, anon, authenticated;
grant select, insert, update, delete on private.marketplace_webhook_inbox to service_role;

comment on table public.marketplace_stores is
  'Tenant-scoped marketplace store metadata for TikTok Shop and Tokopedia; OAuth secrets are stored separately.';
comment on table private.marketplace_credentials is
  'Service-role-only encrypted OAuth credential envelopes; plaintext tokens must never be stored.';
comment on table private.marketplace_webhook_inbox is
  'Service-role-only idempotent webhook inbox for marketplace event processing.';

-- Count directory rows (one row per membership, or one row for an account without an organization).
create or replace function private.master_admin_dashboard_user_count()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  result_count bigint;
begin
  if not private.is_master_admin() then
    raise exception 'Not authorized for Master Admin dashboard';
  end if;
  select count(*)
    into result_count
    from auth.users u
    left join public.organization_members m on m.user_id = u.id;
  return result_count;
end;
$function$;
revoke all on function private.master_admin_dashboard_user_count() from public, anon;
grant execute on function private.master_admin_dashboard_user_count() to authenticated;

create or replace function public.master_admin_dashboard_user_count()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $function$
  select private.master_admin_dashboard_user_count();
$function$;
revoke all on function public.master_admin_dashboard_user_count() from public, anon;
grant execute on function public.master_admin_dashboard_user_count() to authenticated;
