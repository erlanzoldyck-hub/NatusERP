-- Retire legacy Smart Link endpoints after the application feature was removed.
-- Forward-only, source-only hardening. Apply to DEV only after review and explicit approval.
-- Keep historical rows intact; skip absent functions on fresh installations.
do $migration$
begin
  if to_regprocedure('public.create_affiliate_smart_link(uuid,text,text)') is not null then
    execute 'revoke all on function public.create_affiliate_smart_link(uuid,text,text) from public, anon, authenticated';
    execute 'comment on function public.create_affiliate_smart_link(uuid,text,text) is ''Retired NatusERP Smart Link endpoint. Execution revoked; retained only until legacy data retention review.''';
  end if;
  if to_regprocedure('public.resolve_affiliate_smart_link(text,text,text)') is not null then
    execute 'revoke all on function public.resolve_affiliate_smart_link(text,text,text) from public, anon, authenticated';
    execute 'comment on function public.resolve_affiliate_smart_link(text,text,text) is ''Retired NatusERP Smart Link endpoint. Execution revoked; retained only until legacy data retention review.''';
  end if;
end;
$migration$;
