import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { EmployeePortal } from "./EmployeePortal";
import { signOut } from "../actions";

export default async function MyEmployeePage() {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)redirect("/login");
  if(user.app_metadata?.account_type!=="employee")redirect("/app");

  const {data:profileRows,error:profileError}=await supabase.rpc("get_my_employee_profile");
  const profile=Array.isArray(profileRows)?profileRows[0]:null;
  if(profileError||!profile) return <main className="shell" id="top"><header className="topbar"><div className="brand">Natus<span>ERP</span></div><form action={signOut}><button className="btn secondary" type="submit">Keluar</button></form></header><section className="panel"><h1>Portal karyawan belum aktif</h1><p className="muted">Akses akun sudah dikenali, tetapi data portal belum tersedia. Hubungi Owner untuk memeriksa aktivasi akun dan migrasi HRIS.</p></section></main>;

  const [{data:attendance,error:attendanceError},{data:leaveRequests,error:leaveError},{data:payrollSlips,error:payrollError}]=await Promise.all([
    supabase.rpc("get_my_attendance_records"),
    supabase.rpc("get_my_leave_requests"),
    supabase.rpc("get_my_payroll_slips")
  ]);
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Jakarta",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const part=(type:string)=>parts.find(p=>p.type===type)?.value||"";
  const today=part("year")+"-"+part("month")+"-"+part("day");

  return <main className="shell">
    <header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">{profile.full_name} · Portal Karyawan</div></div><Link className="btn secondary" href="#top">Portal Karyawan</Link></header>
    <section className="sales-page-heading"><span className="eyebrow">RUANG KERJA PRIBADI</span><h1>Halo, {profile.full_name} 👋</h1><p className="muted">{profile.job_title||"Karyawan"} · {profile.employee_code||"Tanpa ID"}</p></section>
    {(attendanceError||leaveError)&&<p className="notice-error">Sebagian riwayat belum dapat dimuat. Coba muat ulang halaman.</p>}
    <EmployeePortal profile={profile} attendance={attendance||[]} leaveRequests={leaveRequests||[]} payrollSlips={payrollSlips||[]} today={today}/>
  </main>;
}
