-- Align DEV Smart Link allowlist with the client-side Blibli short-link host.
create or replace function public.create_affiliate_smart_link(p_organization_id uuid,p_marketplace text,p_original_url text)
returns table(tracking_token text) language plpgsql security definer set search_path = '' as $function$
declare v_host text; v_token text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_organization_id is null or not private.is_org_member(p_organization_id) then raise exception 'Not authorized for this organization'; end if;
  if p_marketplace not in ('shopee','lazada','blibli','tiktok','tokopedia') then raise exception 'Unsupported marketplace'; end if;
  if p_original_url is null or char_length(p_original_url) < 12 or char_length(p_original_url) > 4096 or p_original_url !~* '^https://[^[:space:]]+$' then raise exception 'Invalid HTTPS destination'; end if;
  if p_original_url ~* '^https://[^/?#]+:[0-9]+' then raise exception 'Custom destination ports are not allowed'; end if;
  v_host := lower(substring(p_original_url from '^https://([^/:?#]+)'));
  if v_host is null or position('@' in v_host) > 0 then raise exception 'Invalid destination host'; end if;
  if not (
    (p_marketplace='shopee' and v_host = any(array['shopee.co.id','s.shopee.co.id','shp.ee','id.shp.ee','shope.ee']))
    or (p_marketplace='lazada' and v_host = any(array['lazada.co.id','s.lazada.co.id','lazada.com','lzd.co']))
    or (p_marketplace='blibli' and v_host = any(array['blibli.com','s.blibli.com','blib.li','blibli.onelink.me']))
    or (p_marketplace='tiktok' and v_host = any(array['tiktok.com','www.tiktok.com','shop.tiktok.com','vt.tiktok.com','vm.tiktok.com','vt.tokopedia.com','shop-id.tokopedia.com']))
    or (p_marketplace='tokopedia' and v_host = any(array['tokopedia.com','www.tokopedia.com','tokopedia.link','tk.tokopedia.com']))
  ) then raise exception 'Destination host is not allowed for selected marketplace'; end if;
  insert into public.affiliate_smart_links(organization_id,created_by,marketplace,original_url)
  values(p_organization_id,auth.uid(),p_marketplace,p_original_url)
  returning affiliate_smart_links.tracking_token into v_token;
  return query select v_token;
end;
$function$;
