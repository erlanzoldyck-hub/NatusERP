-- Employee account provisioning foundation.
-- Source-control only: do not apply to a production database.
-- Auth administration is performed by the authenticated employee-auth-admin Edge Function.

alter table public.employees
  add column if not exists auth_user_id uuid references auth.users(id) on delete set null,
  add column if not exists auth_enabled boolean not null default false;

create unique index if not exists employees_auth_user_id_unique
  on public.employees(auth_user_id)
  where auth_user_id is not null;

create unique index if not exists employees_org_employee_code_ci_unique
  on public.employees(organization_id, lower(btrim(employee_code)))
  where employee_code is not null;

alter table public.employees
  drop constraint if exists employees_auth_enabled_requires_user;
alter table public.employees
  add constraint employees_auth_enabled_requires_user
  check (auth_enabled = false or auth_user_id is not null);

alter table public.employees
  drop constraint if exists employees_employee_code_login_format;
alter table public.employees
  add constraint employees_employee_code_login_format
  check (employee_code is null or employee_code ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,59}
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('provisioned','password_reset','disabled','enabled')),
  created_at timestamptz not null default now()
);

create index if not exists employee_auth_audit_org_employee_date_idx
  on public.employee_auth_audit(organization_id, employee_id, created_at desc);

alter table public.employee_auth_audit enable row level security;
revoke all on public.employee_auth_audit from public, anon, authenticated;
grant select, insert on public.employee_auth_audit to service_role;

comment on column public.employees.auth_user_id is
  'Supabase Auth user linked to this employee. Provisioned only by the employee-auth-admin Edge Function.';
comment on column public.employees.auth_enabled is
  'Whether employee ID login is enabled. RLS policies must check this flag before granting self-service access.';
comment on table public.employee_auth_audit is
  'Service-role-only audit trail for employee account provisioning, password resets, and access changes. Never stores passwords.';
);

create table if not exists public.employee_auth_audit (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('provisioned','password_reset','disabled','enabled')),
  created_at timestamptz not null default now()
);

create index if not exists employee_auth_audit_org_employee_date_idx
  on public.employee_auth_audit(organization_id, employee_id, created_at desc);

alter table public.employee_auth_audit enable row level security;
revoke all on public.employee_auth_audit from public, anon, authenticated;
grant select, insert on public.employee_auth_audit to service_role;

comment on column public.employees.auth_user_id is
  'Supabase Auth user linked to this employee. Provisioned only by the employee-auth-admin Edge Function.';
comment on column public.employees.auth_enabled is
  'Whether employee ID login is enabled. RLS policies must check this flag before granting self-service access.';
comment on table public.employee_auth_audit is
  'Service-role-only audit trail for employee account provisioning, password resets, and access changes. Never stores passwords.';
