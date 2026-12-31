-- Cover foreign-key columns identified by Supabase Performance Advisor.
-- These indexes support parent-row updates/deletes and FK joins without changing data.
create index if not exists affiliate_smart_links_created_by_idx
  on public.affiliate_smart_links (created_by);

create index if not exists attendance_records_recorded_by_idx
  on public.attendance_records (recorded_by);

create index if not exists employee_auth_audit_actor_id_idx
  on public.employee_auth_audit (actor_id);

create index if not exists employee_auth_audit_employee_id_idx
  on public.employee_auth_audit (employee_id);

create index if not exists leave_requests_requested_by_idx
  on public.leave_requests (requested_by);

create index if not exists leave_requests_reviewed_by_idx
  on public.leave_requests (reviewed_by);
