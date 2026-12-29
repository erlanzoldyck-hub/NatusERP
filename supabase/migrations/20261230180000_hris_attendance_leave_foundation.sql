-- NatusERP HRIS: attendance and leave management foundation.
-- Forward-only additive migration. Review and apply manually in DEV only.
-- No production database changes are performed by this PR.

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  attendance_date date not null default current_date,
  check_in_at timestamptz,
  check_out_at timestamptz,
  attendance_status text not null default 'present'
    check (attendance_status in ('present','late','sick','permission','absent','holiday')),
  note text check (note is null or char_length(note) <= 500),
  source text not null default 'manual' check (source in ('manual','employee','import')),
  recorded_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, attendance_date),
  check (check_out_at is null or check_in_at is not null),
  check (check_out_at is null or check_out_at >= check_in_at)
);

create index if not exists attendance_org_date_idx
  on public.attendance_records(organization_id, attendance_date desc);
create index if not exists attendance_employee_date_idx
  on public.attendance_records(employee_id, attendance_date desc);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  leave_type text not null check (leave_type in ('annual','sick','permission','maternity','unpaid','other')),
  starts_on date not null,
  ends_on date not null,
  reason text not null check (char_length(trim(reason)) between 3 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  requested_by uuid not null default auth.uid() references auth.users(id),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  reviewer_note text check (reviewer_note is null or char_length(reviewer_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on),
  check (
    (status = 'pending' and reviewed_by is null and reviewed_at is null)
    or status <> 'pending'
  )
);

create index if not exists leave_requests_org_status_date_idx
  on public.leave_requests(organization_id, status, starts_on desc);
create index if not exists leave_requests_employee_date_idx
  on public.leave_requests(employee_id, starts_on desc);

alter table public.attendance_records enable row level security;
alter table public.leave_requests enable row level security;

drop policy if exists attendance_hr_select on public.attendance_records;
create policy attendance_hr_select on public.attendance_records
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','hr']));

drop policy if exists attendance_hr_insert on public.attendance_records;
create policy attendance_hr_insert on public.attendance_records
for insert to authenticated
with check (
  private.has_org_role(organization_id, array['owner','admin','hr','manager'])
  and exists (
    select 1 from public.employees e
    where e.id = employee_id and e.organization_id = attendance_records.organization_id
  )
  and recorded_by = (select auth.uid())
);

drop policy if exists attendance_hr_update on public.attendance_records;
create policy attendance_hr_update on public.attendance_records
for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin','hr','manager']))
with check (
  private.has_org_role(organization_id, array['owner','admin','hr','manager'])
  and exists (
    select 1 from public.employees e
    where e.id = employee_id and e.organization_id = attendance_records.organization_id
  )
);

drop policy if exists leave_hr_select on public.leave_requests;
create policy leave_hr_select on public.leave_requests
for select to authenticated
using (private.has_org_role(organization_id, array['owner','admin','manager','hr']));

drop policy if exists leave_hr_insert on public.leave_requests;
create policy leave_hr_insert on public.leave_requests
for insert to authenticated
with check (
  private.has_org_role(organization_id, array['owner','admin','hr'])
  and exists (
    select 1 from public.employees e
    where e.id = employee_id and e.organization_id = leave_requests.organization_id
  )
  and requested_by = (select auth.uid())
  and status = 'pending'
);

drop policy if exists leave_hr_review on public.leave_requests;
create policy leave_hr_review on public.leave_requests
for update to authenticated
using (
  private.has_org_role(organization_id, array['owner','admin','hr'])
  and status = 'pending'
)
with check (
  private.has_org_role(organization_id, array['owner','admin','hr'])
  and status in ('approved','rejected','cancelled')
  and reviewed_by = (select auth.uid())
  and reviewed_at is not null
  and exists (
    select 1 from public.employees e
    where e.id = employee_id and e.organization_id = leave_requests.organization_id
  )
);

grant select, insert, update on public.attendance_records to authenticated;
revoke update on public.leave_requests from authenticated;
grant select, insert on public.leave_requests to authenticated;
grant update (status, reviewed_by, reviewed_at, reviewer_note, updated_at)
  on public.leave_requests to authenticated;

comment on table public.attendance_records is
  'Organization-scoped attendance ledger. Employee self-service is intentionally gated until secure employee identity provisioning is implemented.';
comment on table public.leave_requests is
  'Organization-scoped leave and permission requests. Current initial workflow is HR/Owner managed; employee self-service is gated pending employee authentication.';
