-- NatusERP v2 baseline.
-- This migration is already applied to nts-flow-v2 (project ixyehmuyujljkjprtkrx).
-- It is committed for source control / reproducibility. Do NOT replay manually on that project.
create schema if not exists private;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  business_mode text not null default 'umkm' check (business_mode in ('umkm','enterprise')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner','admin','manager','staff','hr')),
  status text not null default 'active' check (status in ('active','invited','suspended')),
  created_at timestamptz not null default now(),
  unique (organization_id,user_id)
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  sku text,
  name text not null check (char_length(trim(name)) between 1 and 160),
  unit text not null default 'pcs',
  purchase_price numeric not null default 0 check (purchase_price >= 0),
  selling_price numeric not null default 0 check (selling_price >= 0),
  stock_qty numeric not null default 0 check (stock_qty >= 0),
  min_stock_qty numeric not null default 0 check (min_stock_qty >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id,sku)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type text not null check (movement_type in ('in','out','adjustment')),
  quantity numeric not null check (quantity > 0),
  note text,
  occurred_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id)
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  receipt_number text not null,
  total_amount numeric not null default 0 check (total_amount >= 0),
  payment_method text not null default 'cash' check (payment_method in ('cash','transfer','qris','other')),
  note text,
  sold_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  unique (organization_id,receipt_number)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  item_name text not null,
  quantity numeric not null check (quantity > 0),
  unit_price numeric not null check (unit_price >= 0),
  line_total numeric
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  employee_code text,
  full_name text not null check (char_length(trim(full_name)) between 2 and 160),
  job_title text,
  phone text,
  employment_status text not null default 'active' check (employment_status in ('active','inactive','contract')),
  base_salary numeric not null default 0 check (base_salary >= 0),
  joined_on date,
  created_at timestamptz not null default now(),
  unique (organization_id,employee_code)
);

create table public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft','approved','paid')),
  total_amount numeric not null default 0 check (total_amount >= 0),
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  base_salary numeric not null default 0 check (base_salary >= 0),
  additions numeric not null default 0 check (additions >= 0),
  deductions numeric not null default 0 check (deductions >= 0),
  net_amount numeric,
  unique (payroll_run_id,employee_id)
);

create table public.onboarding_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  menu_key text not null check (menu_key in ('home','sales','stock','employees','reports','finance','purchasing','settings')),
  completed_at timestamptz not null default now(),
  primary key (user_id,menu_key)
);

create or replace function private.is_org_member(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$function$;

create or replace function private.bootstrap_org_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.organization_members (organization_id,user_id,role,status)
  values (new.id,new.created_by,'owner','active')
  on conflict (organization_id,user_id) do nothing;
  return new;
end;
$function$;

revoke all on function private.is_org_member(uuid) from public, anon;
revoke all on function private.bootstrap_org_owner() from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_org_member(uuid) to authenticated;

create trigger organizations_add_owner
after insert on public.organizations
for each row execute function private.bootstrap_org_owner();

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;
alter table public.branches enable row level security;
alter table public.products enable row level security;
alter table public.stock_movements enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.employees enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_items enable row level security;
alter table public.onboarding_progress enable row level security;

create policy organizations_insert on public.organizations for insert to authenticated
with check (created_by = (select auth.uid()));
create policy organizations_select on public.organizations for select to authenticated
using (created_by = (select auth.uid()) or private.is_org_member(id));
create policy organizations_update on public.organizations for update to authenticated
using (private.is_org_member(id)) with check (private.is_org_member(id));

create policy profiles_insert_own on public.profiles for insert to authenticated
with check (id = (select auth.uid()));
create policy profiles_select_own on public.profiles for select to authenticated
using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy org_members_select on public.organization_members for select to authenticated
using (user_id = (select auth.uid()) or private.is_org_member(organization_id));

create policy branches_tenant_all on public.branches for all to authenticated
using (private.is_org_member(organization_id)) with check (private.is_org_member(organization_id));
create policy products_tenant_all on public.products for all to authenticated
using (private.is_org_member(organization_id)) with check (private.is_org_member(organization_id));
create policy stock_movements_tenant_all on public.stock_movements for all to authenticated
using (private.is_org_member(organization_id)) with check (private.is_org_member(organization_id));
create policy sales_tenant_all on public.sales for all to authenticated
using (private.is_org_member(organization_id)) with check (private.is_org_member(organization_id));
create policy sale_items_tenant_all on public.sale_items for all to authenticated
using (exists (select 1 from public.sales s where s.id = sale_items.sale_id and private.is_org_member(s.organization_id)))
with check (exists (select 1 from public.sales s where s.id = sale_items.sale_id and private.is_org_member(s.organization_id)));
create policy employees_tenant_all on public.employees for all to authenticated
using (private.is_org_member(organization_id)) with check (private.is_org_member(organization_id));
create policy payroll_runs_tenant_all on public.payroll_runs for all to authenticated
using (private.is_org_member(organization_id)) with check (private.is_org_member(organization_id));
create policy payroll_items_tenant_all on public.payroll_items for all to authenticated
using (exists (select 1 from public.payroll_runs r where r.id = payroll_items.payroll_run_id and private.is_org_member(r.organization_id)))
with check (exists (select 1 from public.payroll_runs r where r.id = payroll_items.payroll_run_id and private.is_org_member(r.organization_id)));
create policy onboarding_progress_own on public.onboarding_progress for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select,insert,update,delete on
  public.organizations, public.profiles, public.organization_members, public.branches,
  public.products, public.stock_movements, public.sales, public.sale_items,
  public.employees, public.payroll_runs, public.payroll_items, public.onboarding_progress
to authenticated;
