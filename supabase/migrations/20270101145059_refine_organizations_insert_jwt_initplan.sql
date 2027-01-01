-- Evaluate the JWT once per statement so the auth RLS initplan advisor can optimize it.
drop policy if exists organizations_insert on public.organizations;

create policy organizations_insert
on public.organizations
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and coalesce(
    ((select auth.jwt()) -> 'app_metadata' ->> 'account_type'),
    ''
  ) <> 'employee'
);
