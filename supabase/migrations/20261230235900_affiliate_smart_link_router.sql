-- NatusERP Smart Link: CuanBalik-style capability token + click logging + safe redirect.
-- Uses the owner's affiliate destination URL as supplied; affiliate parameters are never rewritten.
-- Source-only. Do not apply to DEV/Production without a separate reviewed migration window.

create table public.affiliate_smart_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  marketplace text not null check (marketplace in ('shopee','lazada','blibli','tiktok','tokopedia')),
  original_url text not null check (char_length(original_url) between 12 and 4096),
  tracking_token text not null unique default ('nt_' || encode(gen_random_bytes(16),'hex')),
  click_count integer not null default 0 check (click_count >= 0),
  last_clicked_at timestamptz,
  user_agent text,
  referer text,
  created_at timestamptz not null default now()
);
create index affiliate_smart_links_org_creator_idx
  on public.affiliate_smart_links(organization_id,created_by,created_at desc);
create index affiliate_smart_links_token_idx
  on public.affiliate_smart_links(tracking_token);

alter table public.affiliate_smart_links enable row level security;
revoke all on public.affiliate_smart_links from public, anon, authenticated;
grant select on public.affiliate_smart_links to authenticated;

create policy affiliate_smart_links_select_own
  on public.affiliate_smart_links for select to authenticated
  using (created_by = (select auth.uid()) and private.is_org_member(organization_id));

create policy affiliate_smart_links_anon_token_select
  on public.affiliate_smart_links for select to anon
  using (tracking_token = coalesce(
    (nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-natus-token'),''
  ));

create policy affiliate_smart_links_anon_token_update
  on public.affiliate_smart_links for update to anon
  using (tracking_token = coalesce(
    (nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-natus-token'),''
  ))
  with check (tracking_token = coalesce(
    (nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-natus-token'),''
  ));

grant select (tracking_token,original_url,marketplace) on public.affiliate_smart_links to anon;
grant update (click_count,last_clicked_at,user_agent,referer) on public.affiliate_smart_links to anon;

create or replace function public.create_affiliate_smart_link(
  p_organization_id uuid,
  p_marketplace text,
  p_original_url text
)
returns table(tracking_token text)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_host text;
  v_token text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_organization_id is null or not private.is_org_member(p_organization_id) then
    raise exception 'Not authorized for this organization';
  end if;
  if p_marketplace not in ('shopee','lazada','blibli','tiktok','tokopedia') then
    raise exception 'Unsupported marketplace';
  end if;
  if p_original_url is null or char_length(p_original_url) < 12 or char_length(p_original_url) > 4096
     or p_original_url !~* '^https://[^[:space:]]+$' then
    raise exception 'Invalid HTTPS destination';
  end if;
  if p_original_url ~* '^https://[^/?#]+:[0-9]+' then
    raise exception 'Custom destination ports are not allowed';
  end if;
  v_host := lower(substring(p_original_url from '^https://([^/:?#]+)'));
  if v_host is null or position('@' in v_host) > 0 then
    raise exception 'Invalid destination host';
  end if;
  if not (
    (p_marketplace='shopee' and v_host = any(array['shopee.co.id','s.shopee.co.id','shp.ee','id.shp.ee','shope.ee']))
    or (p_marketplace='lazada' and v_host = any(array['lazada.co.id','s.lazada.co.id','lazada.com','lzd.co']))
    or (p_marketplace='blibli' and v_host = any(array['blibli.com','blib.li','blibli.onelink.me']))
    or (p_marketplace='tiktok' and v_host = any(array['tiktok.com','www.tiktok.com','shop.tiktok.com','vt.tiktok.com','vm.tiktok.com']))
    or (p_marketplace='tokopedia' and v_host = any(array['tokopedia.com','www.tokopedia.com','tokopedia.link','vt.tokopedia.com','tk.tokopedia.com']))
  ) then
    raise exception 'Destination host is not allowed for selected marketplace';
  end if;

  insert into public.affiliate_smart_links(organization_id,created_by,marketplace,original_url)
  values(p_organization_id,auth.uid(),p_marketplace,p_original_url)
  returning affiliate_smart_links.tracking_token into v_token;
  return query select v_token;
end;
$function$;
revoke all on function public.create_affiliate_smart_link(uuid,text,text) from public,anon;
grant execute on function public.create_affiliate_smart_link(uuid,text,text) to authenticated;

create or replace function public.resolve_affiliate_smart_link(
  p_tracking_token text,
  p_user_agent text default null,
  p_referer text default null
)
returns table(destination_url text,marketplace text)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_capability text;
begin
  v_capability := coalesce(
    (nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-natus-token'),''
  );
  if p_tracking_token is null or p_tracking_token !~ '^nt_[a-f0-9]{32}$'
     or p_tracking_token <> v_capability then
    return;
  end if;
  return query
    update public.affiliate_smart_links l
       set click_count = l.click_count + 1,
           last_clicked_at = now(),
           user_agent = left(coalesce(p_user_agent,''),1000),
           referer = left(coalesce(p_referer,''),2000)
     where l.tracking_token = p_tracking_token
    returning l.original_url,l.marketplace;
end;
$function$;
revoke all on function public.resolve_affiliate_smart_link(text,text,text) from public,authenticated;
grant execute on function public.resolve_affiliate_smart_link(text,text,text) to anon;

comment on table public.affiliate_smart_links is
  'CuanBalik-style Smart Link records. Affiliate URLs are stored and redirected unchanged; no member commission split is calculated by NatusERP.';
