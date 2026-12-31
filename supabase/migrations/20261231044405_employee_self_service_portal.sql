-- Employee self-service portal.
-- Safe, fixed-scope RPC wrappers expose only the signed-in employee's own non-payroll data.
-- All data access functions resolve employee identity from auth.uid(); callers cannot supply employee/org IDs.

-- An employee must disable their login before being marked inactive.
alter table public.employees
  drop constraint if exists employees_inactive_login_disabled;
alter table public.employees
  add constraint employees_inactive_login_disabled
  check (employment_status in ('active','contract') or auth_enabled = false);

create or replace function private.is_active_employee()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employees e
    join public.organization_members m
      on m.user_id = e.auth_user_id
     and m.organization_id = e.organization_id
    where e.auth_user_id = (select auth.uid())
      and e.auth_enabled = true
      and e.employment_status in ('active','contract')
      and m.status = 'active'
      and m.role = 'staff'
      and coalesce((select auth.jwt() -> 'app_metadata' ->> 'account_type'), '') = 'employee'
  );
$$;

create or replace function private.get_my_employee_profile()
returns table (
  organization_id uuid,
  employee_id uuid,
  employee_code text,
  full_name text,
  job_title text,
  phone text,
  employment_status text,
  joined_on date
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.organization_id, e.id, e.employee_code, e.full_name,
         e.job_title, e.phone, e.employment_status, e.joined_on
  from public.employees e
  where e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
  limit 1;
$$;

create or replace function private.get_my_attendance_records()
returns table (
  id uuid,
  attendance_date date,
  attendance_status text,
  check_in_at timestamptz,
  check_out_at timestamptz,
  note text
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.attendance_date, a.attendance_status,
         a.check_in_at, a.check_out_at, a.note
  from public.attendance_records a
  join public.employees e on e.id = a.employee_id
  where e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
    and e.organization_id = a.organization_id
  order by a.attendance_date desc
  limit 30;
$$;

create or replace function private.get_my_leave_requests()
returns table (
  id uuid,
  leave_type text,
  starts_on date,
  ends_on date,
  reason text,
  status text,
  reviewer_note text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.leave_type, l.starts_on, l.ends_on,
         l.reason, l.status, l.reviewer_note, l.created_at
  from public.leave_requests l
  join public.employees e on e.id = l.employee_id
  where e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
    and e.organization_id = l.organization_id
  order by l.created_at desc
  limit 30;
$$;

create or replace function private.employee_check_in(p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee_id uuid;
  v_organization_id uuid;
  v_attendance_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_note is not null and char_length(p_note) > 500 then raise exception 'Note is too long'; end if;

  select e.id, e.organization_id into v_employee_id, v_organization_id
  from public.employees e
  where e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
  limit 1;
  if not found then raise exception 'Employee access is not active'; end if;

  insert into public.attendance_records (
    organization_id, employee_id, attendance_date, check_in_at,
    attendance_status, note, source, recorded_by
  ) values (
    v_organization_id, v_employee_id,
    (now() at time zone 'Asia/Jakarta')::date,
    now(), 'present', nullif(trim(coalesce(p_note,'')), ''),
    'employee', (select auth.uid())
  )
  returning id into v_attendance_id;

  return v_attendance_id;
exception
  when unique_violation then
    raise exception 'Attendance for today has already been recorded';
end;
$$;

create or replace function private.employee_check_out()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attendance_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  update public.attendance_records a
  set check_out_at = now(), updated_at = now()
  from public.employees e
  where e.id = a.employee_id
    and e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
    and e.organization_id = a.organization_id
    and a.attendance_date = (now() at time zone 'Asia/Jakarta')::date
    and a.check_in_at is not null
    and a.check_out_at is null
  returning a.id into v_attendance_id;

  if v_attendance_id is null then
    raise exception 'No open check-in was found for today';
  end if;
  return v_attendance_id;
end;
$$;

create or replace function private.employee_request_leave(
  p_leave_type text,
  p_starts_on date,
  p_ends_on date,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employee_id uuid;
  v_organization_id uuid;
  v_request_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_leave_type is null or p_leave_type not in ('annual','sick','permission','maternity','unpaid','other') then
    raise exception 'Invalid leave type';
  end if;
  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'Invalid leave date range';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 or char_length(p_reason) > 1000 then
    raise exception 'Leave reason must contain 3–1000 characters';
  end if;

  select e.id, e.organization_id into v_employee_id, v_organization_id
  from public.employees e
  where e.auth_user_id = (select auth.uid())
    and e.auth_enabled = true
    and e.employment_status in ('active','contract')
    and private.is_active_employee()
  limit 1;
  if not found then raise exception 'Employee access is not active'; end if;

  -- Serialize overlapping leave requests for this employee to avoid concurrent double-booking.
  perform pg_advisory_xact_lock(hashtextextended(v_employee_id::text, 0));

  if exists (
    select 1 from public.leave_requests l
    where l.employee_id = v_employee_id
      and l.organization_id = v_organization_id
      and l.status in ('pending','approved')
      and daterange(l.starts_on, l.ends_on, '[]') && daterange(p_starts_on, p_ends_on, '[]')
  ) then
    raise exception 'A leave request already overlaps these dates';
  end if;

  insert into public.leave_requests (
    organization_id, employee_id, leave_type, starts_on, ends_on,
    reason, status, requested_by
  ) values (
    v_organization_id, v_employee_id, p_leave_type, p_starts_on,
    p_ends_on, trim(p_reason), 'pending', (select auth.uid())
  )
  returning id into v_request_id;

  return v_request_id;
end;
$$;

grant usage on schema private to authenticated;
revoke all on function private.is_active_employee() from public, anon;
revoke all on function private.get_my_employee_profile() from public, anon;
revoke all on function private.get_my_attendance_records() from public, anon;
revoke all on function private.get_my_leave_requests() from public, anon;
revoke all on function private.employee_check_in(text) from public, anon;
revoke all on function private.employee_check_out() from public, anon;
revoke all on function private.employee_request_leave(text,date,date,text) from public, anon;
grant execute on function private.is_active_employee() to authenticated;
grant execute on function private.get_my_employee_profile() to authenticated;
grant execute on function private.get_my_attendance_records() to authenticated;
grant execute on function private.get_my_leave_requests() to authenticated;
grant execute on function private.employee_check_in(text) to authenticated;
grant execute on function private.employee_check_out() to authenticated;
grant execute on function private.employee_request_leave(text,date,date,text) to authenticated;

create or replace function public.get_my_employee_profile()
returns table (
  organization_id uuid, employee_id uuid, employee_code text,
  full_name text, job_title text, phone text, employment_status text, joined_on date
)
language sql stable security invoker set search_path = ''
as $$ select * from private.get_my_employee_profile(); $$;

create or replace function public.get_my_attendance_records()
returns table (
  id uuid, attendance_date date, attendance_status text,
  check_in_at timestamptz, check_out_at timestamptz, note text
)
language sql stable security invoker set search_path = ''
as $$ select * from private.get_my_attendance_records(); $$;

create or replace function public.get_my_leave_requests()
returns table (
  id uuid, leave_type text, starts_on date, ends_on date,
  reason text, status text, reviewer_note text, created_at timestamptz
)
language sql stable security invoker set search_path = ''
as $$ select * from private.get_my_leave_requests(); $$;

create or replace function public.employee_check_in(p_note text default null)
returns uuid language sql security invoker set search_path = ''
as $$ select private.employee_check_in(p_note); $$;

create or replace function public.employee_check_out()
returns uuid language sql security invoker set search_path = ''
as $$ select private.employee_check_out(); $$;

create or replace function public.employee_request_leave(
  p_leave_type text, p_starts_on date, p_ends_on date, p_reason text
)
returns uuid language sql security invoker set search_path = ''
as $$ select private.employee_request_leave(p_leave_type,p_starts_on,p_ends_on,p_reason); $$;

revoke all on function public.get_my_employee_profile() from public, anon;
revoke all on function public.get_my_attendance_records() from public, anon;
revoke all on function public.get_my_leave_requests() from public, anon;
revoke all on function public.employee_check_in(text) from public, anon;
revoke all on function public.employee_check_out() from public, anon;
revoke all on function public.employee_request_leave(text,date,date,text) from public, anon;
grant execute on function public.get_my_employee_profile() to authenticated;
grant execute on function public.get_my_attendance_records() to authenticated;
grant execute on function public.get_my_leave_requests() to authenticated;
grant execute on function public.employee_check_in(text) to authenticated;
grant execute on function public.employee_check_out() to authenticated;
grant execute on function public.employee_request_leave(text,date,date,text) to authenticated;
