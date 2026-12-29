import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EmployeePortal } from "./EmployeePortal";

export default async function MyEmployeePage() {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)redirect("/login");
  if(user.app_metadata?.account_type!=="employee")redirect("/app");

  const {data:profileRows,error:profileError}=await supabase.rpc("get_my_employee_profile");
  const profile=Array.isArray(profileRows)?profileRows[0]:null;
  if(profileError||!profile)redirect("/app?error=Akses%20karyawan%20tidak%20aktif");

  const [{data:attendance,error:attendanceError},{data:leaveRequests,error:leaveError}]=await Promise.all([
    supabase.rpc("get_my_attendance_records"),
    supabase.rpc("get_my_leave_requests")
  ]);
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

  return <main className="shell">
    <header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">{profile.full_name} · Portal Karyawan</div></div><Link className="btn secondary" href="/app">← Beranda</Link></header>
    <section className="sales-page-heading"><span className="eyebrow">RUANG KERJA PRIBADI</span><h1>Halo, {profile.full_name} 👋</h1><p className="muted">{profile.job_title||"Karyawan"} · {profile.employee_code||"Tanpa ID"}</p></section>
    {(attendanceError||leaveError)&&<p className="notice-error">Sebagian riwayat belum dapat dimuat. Coba muat ulang halaman.</p>}
    <EmployeePortal profile={profile} attendance={attendance||[]} leaveRequests={leaveRequests||[]} today={today}/>
  </main>;
}
