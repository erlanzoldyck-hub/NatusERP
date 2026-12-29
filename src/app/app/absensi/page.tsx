import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AttendanceWorkspace } from "./AttendanceWorkspace";

export default async function AttendancePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_members")
    .select("organization_id,role,organizations(id,name)")
    .eq("user_id", user.id).eq("status", "active");
  const member: any = memberships?.[0];
  const org: any = member?.organizations;
  if (!org || !["owner","admin","hr"].includes(member.role)) redirect("/app");
  const [{ data: employees, error: employeeError }, { data: attendance, error: attendanceError }, { data: leaveRequests, error: leaveError }] = await Promise.all([
    supabase.from("employees").select("id,full_name,employee_code").eq("organization_id",org.id).in("employment_status",["active","contract"]).order("full_name"),
    supabase.from("attendance_records").select("id,attendance_date,attendance_status,check_in_at,check_out_at,note,employees(full_name)").eq("organization_id",org.id).order("attendance_date",{ascending:false}).limit(100),
    supabase.from("leave_requests").select("id,leave_type,starts_on,ends_on,reason,status,reviewer_note,employees(full_name)").eq("organization_id",org.id).order("created_at",{ascending:false}).limit(100)
  ]);
  return <main className="shell">
    <header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">{org.name} · HRIS</div></div><Link className="btn secondary" href="/app">← Kembali</Link></header>
    <section className="sales-page-heading"><span className="eyebrow">MODUL HRIS</span><h1>Absensi, izin & cuti</h1><p className="muted">Catat kehadiran tim dan kelola persetujuan izin atau cuti.</p></section>
    {(employeeError||attendanceError||leaveError)&&<p className="notice-error">Sebagian data HRIS gagal dimuat. Periksa migrasi dan izin database DEV.</p>}
    <AttendanceWorkspace organizationId={org.id} employees={employees||[]} attendance={attendance||[]} leaveRequests={leaveRequests||[]} schemaReady={!attendanceError&&!leaveError}/>
  </main>;
}
