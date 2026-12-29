-- Sales audit ledger foundation. The follow-up migrations add guards and role-scoped RPCs.
create table if not exists public.sales_audit_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete restrict,
  actor_id uuid not null references auth.users(id),
  action text not null check (action in ('created','voided')),
  reason text,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_sales_audit_actor_id on public.sales_audit_log(actor_id);
create index if not exists idx_sales_audit_sale_id on public.sales_audit_log(sale_id);
create index if not exists sales_audit_log_org_sale_created_idx
  on public.sales_audit_log(organization_id, sale_id, created_at desc);

alter table public.sales_audit_log enable row level security;
drop policy if exists sales_audit_select_member on public.sales_audit_log;
create policy sales_audit_select_member on public.sales_audit_log
for select to authenticated
using (private.is_org_member(organization_id));

revoke all on public.sales_audit_log from public, anon, authenticated;
grant select on public.sales_audit_log to authenticated;
