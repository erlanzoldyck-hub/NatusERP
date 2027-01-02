begin;
revoke all on function private.has_branch_access(uuid,uuid,text[]) from public,anon;
grant execute on function private.has_branch_access(uuid,uuid,text[]) to authenticated;
revoke all on function private.can_manage_branch_assignments(uuid) from public,anon;
grant execute on function private.can_manage_branch_assignments(uuid) to authenticated;
revoke all on function private.set_hris_branch_snapshot() from public,anon,authenticated;
commit;