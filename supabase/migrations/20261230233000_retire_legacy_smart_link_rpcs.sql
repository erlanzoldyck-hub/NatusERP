-- Retire legacy Smart Link endpoints after the application feature was removed.
-- Forward-only, source-only hardening. Apply to DEV only after review and explicit approval.
-- Keep historical rows intact; this migration only removes API execution privileges.
revoke all on function public.create_affiliate_smart_link(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.resolve_affiliate_smart_link(text, text, text)
  from public, anon, authenticated;
comment on function public.create_affiliate_smart_link(uuid, text, text) is
  'Retired NatusERP Smart Link endpoint. Execution revoked; retained only until legacy data retention review.';
comment on function public.resolve_affiliate_smart_link(text, text, text) is
  'Retired NatusERP Smart Link endpoint. Execution revoked; retained only until legacy data retention review.';
