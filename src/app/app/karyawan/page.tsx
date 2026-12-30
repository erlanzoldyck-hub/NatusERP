import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EmployeeWorkspace } from "./EmployeeWorkspace";
import { GuidedTour } from "../GuidedTour";

export default async function EmployeesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: tourProgress } = await supabase.from("onboarding_progress").select("status,current_step").eq("user_id", user.id).eq("menu_key", "employees").maybeSingle();

  const { data: members } = await supabase.from("organization_members")
    .select("organization_id,role,organizations(id,name,slug)")
    .eq("user_id", user.id).eq("status", "active");
  const member: any = members?.[0];
  const org: any = member?.organizations;
  if (!org || !["owner","admin","hr"].includes(member.role)) redirect("/app");

  const baseFields = "id,employee_code,full_name,job_title,phone,employment_status,joined_on,base_salary,fixed_allowance,bpjs_health_enabled,bpjs_employment_enabled,ptkp_status";
  const current = await supabase.from("employees")
    .select(baseFields + ",auth_user_id,auth_enabled")
    .eq("organization_id", org.id).order("full_name");
  let employees: any[] = current.data || [];
  let error: any = current.error;
  let authSchemaReady = !current.error;

  if (current.error && /auth_user_id|auth_enabled|schema cache|does not exist/i.test(current.error.message || "")) {
    const legacy = await supabase.from("employees").select(baseFields)
      .eq("organization_id", org.id).order("full_name");
    employees = (legacy.data || []).map((row: any) => ({ ...row, auth_user_id: null, auth_enabled: false }));
    error = legacy.error;
    authSchemaReady = false;
  }

  return <main className="shell">
    <header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">{org.name} · Karyawan</div></div><GuidedTour menuKey="employees" initialStatus={(tourProgress?.status||"not_started") as any} initialStep={tourProgress?.current_step||0} autoStart={!tourProgress}/><Link className="btn secondary" href="/app">← Kembali ke workspace</Link></header>
    <section className="sales-page-heading"><span className="eyebrow">MODUL HRIS</span><h1>Data Karyawan</h1><p className="muted">Kelola identitas kerja, jabatan, cabang, dan status karyawan.</p></section>
    {error && <p className="notice-error">Data karyawan gagal dimuat. Periksa izin HR dan skema database.</p>}
    {!authSchemaReady && !error && <p className="notice-error">Fitur akses ID Karyawan menunggu migrasi database DEV. Login email tetap tersedia.</p>}
    <EmployeeWorkspace organizationId={org.id} role={member.role} employees={employees} authSchemaReady={authSchemaReady} organizationSlug={org.slug}/>
  </main>;
}
