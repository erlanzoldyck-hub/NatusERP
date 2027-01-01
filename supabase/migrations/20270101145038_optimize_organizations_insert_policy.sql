-- Optimize the organization INSERT policy by evaluating JWT claims once per statement.
-- This preserves the existing access rule while avoiding per-row auth.jwt() evaluation.
drop policy if exists organizations_insert on public.organizations;

create policy organizations_insert
on public.organizations
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and coalesce(
    (select (auth.jwt() -> 'app_metadata' ->> 'account_type')),
    ''
  ) <> 'employee'
);
