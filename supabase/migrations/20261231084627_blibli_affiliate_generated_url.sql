-- Extend the existing Smart Link ledger without changing or deleting historical rows.
-- created_by remains the authenticated member FK; member_id is a generated alias
-- so the requested member identity is queryable without duplicating client input.
alter table public.affiliate_smart_links
  add column if not exists generated_url text,
  add column if not exists member_id uuid generated always as (created_by) stored;

comment on column public.affiliate_smart_links.generated_url is
  'Generated marketplace URL returned to the member for copying; original_url remains the pasted source URL.';
comment on column public.affiliate_smart_links.member_id is
  'Generated alias of created_by (auth.users.id); cannot be supplied or spoofed by clients.';

alter table public.affiliate_smart_links
  drop constraint if exists affiliate_smart_links_generated_url_length;

alter table public.affiliate_smart_links
  add constraint affiliate_smart_links_generated_url_length
  check (generated_url is null or char_length(generated_url) between 12 and 4096);

drop policy if exists affiliate_smart_links_insert_own on public.affiliate_smart_links;
create policy affiliate_smart_links_insert_own
  on public.affiliate_smart_links
  for insert
  to authenticated
  with check (
    created_by = (select auth.uid())
    and private.is_org_member(organization_id)
  );
