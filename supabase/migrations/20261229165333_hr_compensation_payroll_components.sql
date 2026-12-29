-- HR compensation profile and auditable payroll component snapshots.
alter table public.employees
  add column if not exists fixed_allowance numeric not null default 0 check (fixed_allowance >= 0),
  add column if not exists bpjs_health_enabled boolean not null default false,
  add column if not exists bpjs_employment_enabled boolean not null default false,
  add column if not exists ptkp_status text not null default 'TK/0'
    check (ptkp_status in ('TK/0','TK/1','TK/2','TK/3','K/0','K/1','K/2','K/3'));

alter table public.payroll_items
  add column if not exists bpjs_health_employee numeric not null default 0 check (bpjs_health_employee >= 0),
  add column if not exists bpjs_employment_employee numeric not null default 0 check (bpjs_employment_employee >= 0),
  add column if not exists pph21 numeric not null default 0 check (pph21 >= 0),
  add column if not exists other_deductions numeric not null default 0 check (other_deductions >= 0),
  add column if not exists employer_contributions numeric not null default 0 check (employer_contributions >= 0);

create or replace function public.create_payroll_run(
  p_organization_id uuid,p_period_start date,p_period_end date,p_items jsonb
)
returns table(payroll_run_id uuid,total_amount numeric)
language plpgsql security invoker set search_path='' as $function$
declare run_id uuid; total numeric; inserted_count integer;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_period_start is null or p_period_end is null or p_period_end<p_period_start then raise exception 'Invalid payroll period'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>500 then raise exception 'Payroll requires 1-500 items'; end if;
 if not private.has_org_role(p_organization_id,array['owner','admin','hr']) then raise exception 'Not authorized'; end if;
 insert into public.payroll_runs(organization_id,period_start,period_end,status,total_amount)
 values(p_organization_id,p_period_start,p_period_end,'draft',0) returning id into run_id;
 insert into public.payroll_items(
   payroll_run_id,employee_id,base_salary,additions,deductions,net_amount,
   bpjs_health_employee,bpjs_employment_employee,pph21,other_deductions,employer_contributions
 )
 select run_id,e.id,e.base_salary,
   e.fixed_allowance + coalesce((x->>'additions')::numeric,0),
   coalesce((x->>'bpjs_health_employee')::numeric,0)
     + coalesce((x->>'bpjs_employment_employee')::numeric,0)
     + coalesce((x->>'pph21')::numeric,0)
     + coalesce((x->>'other_deductions')::numeric,0),
   e.base_salary + e.fixed_allowance + coalesce((x->>'additions')::numeric,0)
     - coalesce((x->>'bpjs_health_employee')::numeric,0)
     - coalesce((x->>'bpjs_employment_employee')::numeric,0)
     - coalesce((x->>'pph21')::numeric,0)
     - coalesce((x->>'other_deductions')::numeric,0),
   coalesce((x->>'bpjs_health_employee')::numeric,0),
   coalesce((x->>'bpjs_employment_employee')::numeric,0),
   coalesce((x->>'pph21')::numeric,0),
   coalesce((x->>'other_deductions')::numeric,0),
   coalesce((x->>'employer_contributions')::numeric,0)
 from jsonb_array_elements(p_items) x
 join public.employees e on e.id=(x->>'employee_id')::uuid
   and e.organization_id=p_organization_id and e.employment_status in ('active','contract')
 where coalesce((x->>'additions')::numeric,0)>=0
   and coalesce((x->>'bpjs_health_employee')::numeric,0)>=0
   and coalesce((x->>'bpjs_employment_employee')::numeric,0)>=0
   and coalesce((x->>'pph21')::numeric,0)>=0
   and coalesce((x->>'other_deductions')::numeric,0)>=0
   and coalesce((x->>'employer_contributions')::numeric,0)>=0
   and e.base_salary+e.fixed_allowance+coalesce((x->>'additions')::numeric,0)
     >= coalesce((x->>'bpjs_health_employee')::numeric,0)
       +coalesce((x->>'bpjs_employment_employee')::numeric,0)
       +coalesce((x->>'pph21')::numeric,0)
       +coalesce((x->>'other_deductions')::numeric,0);
 get diagnostics inserted_count = row_count;
 if inserted_count<>jsonb_array_length(p_items) then raise exception 'Invalid or duplicate employee payroll item'; end if;
 select coalesce(sum(net_amount),0) into total from public.payroll_items where payroll_run_id=run_id;
 update public.payroll_runs set total_amount=total where id=run_id;
 return query select run_id,total;
end;$function$;
revoke all on function public.create_payroll_run(uuid,date,date,jsonb) from public,anon;
grant execute on function public.create_payroll_run(uuid,date,date,jsonb) to authenticated;
