begin;
create table if not exists public.branch_member_assignments(
 id uuid primary key default gen_random_uuid(),
 organization_id uuid not null references public.organizations(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 branch_id uuid not null references public.branches(id) on delete cascade,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 unique(organization_id,user_id,branch_id)
);
alter table public.branch_member_assignments alter column created_by drop not null;
create index if not exists branch_member_assignments_user_org_idx on public.branch_member_assignments(user_id,organization_id);
create index if not exists branch_member_assignments_branch_idx on public.branch_member_assignments(branch_id,organization_id);
insert into public.branches(organization_id,name,address,is_active)
select o.id,'Cabang Utama',null,true from public.organizations o
where not exists(select 1 from public.branches b where b.organization_id=o.id);
update public.products p set branch_id=b.id from public.branches b
where b.organization_id=p.organization_id and p.branch_id is null and b.name='Cabang Utama';
update public.employees e set branch_id=b.id from public.branches b
where b.organization_id=e.organization_id and e.branch_id is null and b.name='Cabang Utama';
insert into public.branch_member_assignments(organization_id,user_id,branch_id)
select m.organization_id,m.user_id,b.id from public.organization_members m
join public.branches b on b.organization_id=m.organization_id and b.name='Cabang Utama'
where m.status='active' and m.role in ('manager','staff') on conflict do nothing;
alter table public.stock_movements add column if not exists branch_id uuid references public.branches(id) on delete restrict;
update public.stock_movements sm set branch_id=p.branch_id from public.products p
where p.id=sm.product_id and p.organization_id=sm.organization_id and sm.branch_id is null;
alter table public.attendance_records add column if not exists branch_id uuid references public.branches(id) on delete restrict;
update public.attendance_records a set branch_id=e.branch_id from public.employees e
where e.id=a.employee_id and e.organization_id=a.organization_id and a.branch_id is null;
alter table public.leave_requests add column if not exists branch_id uuid references public.branches(id) on delete restrict;
update public.leave_requests l set branch_id=e.branch_id from public.employees e
where e.id=l.employee_id and e.organization_id=l.organization_id and l.branch_id is null;
alter table public.payroll_items add column if not exists branch_id uuid references public.branches(id) on delete restrict;
update public.payroll_items pi set branch_id=e.branch_id from public.employees e
where e.id=pi.employee_id and pi.branch_id is null;
create or replace function private.has_branch_access(target_org uuid,target_branch uuid,allowed_roles text[])
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.organization_members m
 where m.organization_id=target_org and m.user_id=(select auth.uid()) and m.status='active' and m.role=any(allowed_roles)
 and coalesce((select auth.jwt()->'app_metadata'->>'account_type'),'')<>'employee'
 and (m.role in ('owner','admin','hr') or exists(select 1 from public.branch_member_assignments a
 where a.organization_id=target_org and a.user_id=m.user_id and a.branch_id=target_branch)));
$$;
create or replace function private.can_manage_branch_assignments(target_org uuid)
returns boolean language sql stable security definer set search_path='' as $$ select private.has_org_role(target_org,array['owner','admin','hr']); $$;
alter table public.branch_member_assignments enable row level security;
drop policy if exists branch_assignments_select on public.branch_member_assignments;
create policy branch_assignments_select on public.branch_member_assignments for select to authenticated
using(private.has_org_role(organization_id,array['owner','admin','hr']) or (user_id=(select auth.uid()) and private.has_org_role(organization_id,array['manager','staff'])));
drop policy if exists branch_assignments_manage on public.branch_member_assignments;
create policy branch_assignments_manage on public.branch_member_assignments for all to authenticated
using(private.can_manage_branch_assignments(organization_id)) with check(private.can_manage_branch_assignments(organization_id));
drop policy if exists products_select_member on public.products;
create policy products_select_branch on public.products for select to authenticated
using(private.has_branch_access(organization_id,branch_id,array['owner','admin','hr','manager','staff']));
drop policy if exists products_insert_manager on public.products;
create policy products_insert_branch on public.products for insert to authenticated
with check(private.has_branch_access(organization_id,branch_id,array['owner','admin','manager']));
drop policy if exists products_update_manager on public.products;
create policy products_update_branch on public.products for update to authenticated
using(private.has_branch_access(organization_id,branch_id,array['owner','admin','manager']))
with check(private.has_branch_access(organization_id,branch_id,array['owner','admin','manager']));
drop policy if exists stock_movements_select_operator on public.stock_movements;
create policy stock_movements_select_branch on public.stock_movements for select to authenticated
using(private.has_branch_access(organization_id,branch_id,array['owner','admin','hr','manager','staff']));
drop policy if exists sales_select_member on public.sales;
create policy sales_select_branch on public.sales for select to authenticated
using(private.has_branch_access(organization_id,branch_id,array['owner','admin','hr','manager','staff']));
drop policy if exists branches_select_member on public.branches;
create policy branches_select_member on public.branches for select to authenticated
using(private.has_org_role(organization_id,array['owner','admin','hr']) or private.has_branch_access(organization_id,id,array['manager','staff']));
drop policy if exists branches_insert_manager on public.branches;
create policy branches_insert_admin on public.branches for insert to authenticated
with check(private.has_org_role(organization_id,array['owner','admin']));
drop policy if exists branches_update_manager on public.branches;
create policy branches_update_admin on public.branches for update to authenticated
using(private.has_org_role(organization_id,array['owner','admin'])) with check(private.has_org_role(organization_id,array['owner','admin']));
grant execute on function private.has_branch_access(uuid,uuid,text[]) to authenticated;
grant execute on function private.can_manage_branch_assignments(uuid) to authenticated;
commit;