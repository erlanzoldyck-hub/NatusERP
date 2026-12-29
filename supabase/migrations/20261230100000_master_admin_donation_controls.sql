-- NatusERP Master Admin and donation destination controls.
-- Access is bound to a verified Supabase Auth user whose email is explicitly allowlisted.
create table if not exists public.master_admin_allowlist (
  email text primary key,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  constraint master_admin_allowlist_email_lower check (email = lower(trim(email)) and position('@' in email) > 1)
);
alter table public.master_admin_allowlist enable row level security;
revoke all on public.master_admin_allowlist from anon, authenticated;

insert into public.master_admin_allowlist(email, enabled)
values ('rakitlabs.co@gmail.com', true)
on conflict (email) do update set enabled = excluded.enabled;

create or replace function private.is_master_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from auth.users u
    join public.master_admin_allowlist a
      on a.email = lower(u.email)
     and a.enabled = true
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$function$;
revoke all on function private.is_master_admin() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_master_admin() to authenticated;

create table if not exists public.donation_destinations (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('DANA','OVO','GoPay','ShopeePay','Bank')),
  account_label text not null check (char_length(trim(account_label)) between 2 and 80),
  account_number text not null check (char_length(trim(account_number)) between 4 and 80),
  account_holder text not null check (char_length(trim(account_holder)) between 2 and 120),
  note text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists donation_destinations_active_order_idx
  on public.donation_destinations(is_active, sort_order, created_at);
alter table public.donation_destinations enable row level security;
revoke all on public.donation_destinations from anon, authenticated;
grant select, insert, update, delete on public.donation_destinations to authenticated;

create policy donation_destinations_read_active
on public.donation_destinations for select to authenticated
using (is_active = true or (select private.is_master_admin()));
create policy donation_destinations_master_insert
on public.donation_destinations for insert to authenticated
with check ((select private.is_master_admin()));
create policy donation_destinations_master_update
on public.donation_destinations for update to authenticated
using ((select private.is_master_admin()))
with check ((select private.is_master_admin()));
create policy donation_destinations_master_delete
on public.donation_destinations for delete to authenticated
using ((select private.is_master_admin()));

create or replace function public.master_admin_dashboard_summary()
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
revoke all on function public.master_admin_dashboard_summary() from public, anon;
grant execute on function public.master_admin_dashboard_summary() to authenticated;

create or replace function public.is_current_user_master_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.is_master_admin();
$function$;
revoke all on function public.is_current_user_master_admin() from public, anon;
grant execute on function public.is_current_user_master_admin() to authenticated;

comment on table public.master_admin_allowlist is
  'Restricted email allowlist for verified RakitLabs NatusERP Master Admin accounts.';
comment on table public.donation_destinations is
  'Donation payment destinations; management is restricted to verified Master Admin accounts.';
