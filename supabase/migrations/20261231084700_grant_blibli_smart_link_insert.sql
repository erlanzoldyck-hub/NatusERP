-- The RLS INSERT policy is only effective when authenticated has table privilege.
-- Row ownership and active-organization membership remain enforced by RLS.
grant insert on table public.affiliate_smart_links to authenticated;
