"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { employeeCheckIn, employeeCheckOut, employeeRequestLeave } from "./actions";
import { createClient } from "@/lib/supabase/client";

type Profile = { organization_id: string; employee_id: string; employee_code: string | null; full_name: string; job_title: string | null; phone: string | null; employment_status: string; joined_on: string | null };
type Attendance = { id: string; attendance_date: string; attendance_status: string; check_in_at: string | null; check_out_at: string | null; note: string | null };
type Leave = { id: string; leave_type: string; starts_on: string; ends_on: string; reason: string; status: string; reviewer_note: string | null; created_at: string };
type PayrollSlip = { payroll_run_id:string; period_start:string; period_end:string; payroll_status:string; total_amount:number|string; base_salary:number|string; additions:number|string; bpjs_health_employee:number|string; bpjs_employment_employee:number|string; pph21:number|string; other_deductions:number|string; deductions:number|string; employer_contributions:number|string; net_amount:number|string; created_at:string };
const leaveTypes: Record<string,string> = { annual:"Cuti tahunan", sick:"Sakit", permission:"Izin", maternity:"Cuti melahirkan", unpaid:"Cuti tanpa upah", other:"Lainnya" };
const leaveStatuses: Record<string,string> = { pending:"Menunggu HR", approved:"Disetujui", rejected:"Ditolak", cancelled:"Dibatalkan" };
const attendanceStatuses: Record<string,string> = { present:"Hadir", late:"Terlambat", sick:"Sakit", permission:"Izin", absent:"Tidak hadir", holiday:"Libur" };
const dateLabel = (v:string) => new Date(v+"T00:00:00").toLocaleDateString("id-ID",{dateStyle:"medium",timeZone:"Asia/Jakarta"});
const timeLabel = (v:string|null) => v ? new Date(v).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}) : "—";
const statusLabel = (v:string) => v==="active"?"Aktif":v==="contract"?"Kontrak":v==="inactive"?"Tidak aktif":v;
const moneyLabel = (v:number|string) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v)||0);

export function EmployeePortal({ profile, attendance, leaveRequests, payrollSlips, today }: {
  profile: Profile; attendance: Attendance[]; leaveRequests: Leave[]; payrollSlips: PayrollSlip[]; today: string;
}) {
  const router=useRouter();
  const [note,setNote]=useState("");
  const [leaveType,setLeaveType]=useState<"annual"|"sick"|"permission"|"maternity"|"unpaid"|"other">("annual");
  const [starts,setStarts]=useState(today),[ends,setEnds]=useState(today),[reason,setReason]=useState("");
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[isError,setIsError]=useState(false);
  const [loggingOut,setLoggingOut]=useState(false);
  async function logout(){setLoggingOut(true);const supabase=createClient();const {error}=await supabase.auth.signOut();if(error){setLoggingOut(false);setMessage("Belum berhasil keluar. Coba lagi.");setIsError(true);return;}router.replace("/login");router.refresh();}
  const todayRecord=attendance.find(a=>a.attendance_date===today);
  const pendingLeaves=leaveRequests.filter(l=>l.status==="pending").length;
  const attendanceCount=attendance.filter(a=>["present","late"].includes(a.attendance_status)).length;
  async function checkIn(){setBusy(true);const r=await employeeCheckIn(note);setBusy(false);setMessage(r.ok?r.message:r.error);setIsError(!r.ok);if(r.ok){setNote("");router.refresh();}}
  async function checkOut(){setBusy(true);const r=await employeeCheckOut();setBusy(false);setMessage(r.ok?r.message:r.error);setIsError(!r.ok);if(r.ok)router.refresh();}
  async function requestLeave(e:React.FormEvent){e.preventDefault();if(ends<starts){setMessage("Tanggal selesai tidak boleh sebelum tanggal mulai.");setIsError(true);return;}setBusy(true);const r=await employeeRequestLeave({leaveType,startsOn:starts,endsOn:ends,reason});setBusy(false);setMessage(r.ok?r.message:r.error);setIsError(!r.ok);if(r.ok){setReason("");router.refresh();}}
  return <div className="employee-portal">
    <div className="employee-portal-toolbar"><span className="eyebrow">PORTAL KARYAWAN</span><button className="btn btn-secondary employee-logout" type="button" disabled={loggingOut} onClick={logout}>{loggingOut?"Keluar…":"Keluar"}</button></div>
    <section className="employee-profile-card">
      <div className="employee-avatar" aria-hidden="true">{profile.full_name.trim().charAt(0).toUpperCase()}</div>
      <div className="employee-profile-main"><span className="eyebrow">PROFIL SAYA</span><h2>{profile.full_name}</h2><p>{profile.job_title||"Karyawan"} · ID {profile.employee_code||"belum tersedia"}</p></div>
      <span className={"employee-status-pill "+(profile.employment_status==="active"?"is-active":"")}>{statusLabel(profile.employment_status)}</span>
      <div className="employee-profile-details">
        <div><span>Nomor telepon</span><strong>{profile.phone||"Belum diisi"}</strong></div>
        <div><span>Bergabung sejak</span><strong>{profile.joined_on?dateLabel(profile.joined_on):"Belum tercatat"}</strong></div>
      </div>
    </section>
    <nav className="employee-quick-nav" aria-label="Navigasi portal karyawan">
      <a href="#kehadiran">Kehadiran</a><a href="#pengajuan">Izin & cuti</a><a href="#slip-gaji">Slip gaji</a><a href="#riwayat">Riwayat</a><a href="#profil">Profil</a>
    </nav>
    {message&&<p className={isError?"notice-error":"notice-success"} role={isError?"alert":"status"}>{message}</p>}
    <div className="employee-stats-grid">
      <article className="employee-stat"><span>Catatan hadir di riwayat</span><strong>{attendanceCount}</strong><small>Hadir atau terlambat</small></article>
      <article className="employee-stat"><span>Pengajuan menunggu</span><strong>{pendingLeaves}</strong><small>Perlu ditinjau HR</small></article>
      <article className="employee-stat"><span>Riwayat pengajuan</span><strong>{leaveRequests.length}</strong><small>Total pengajuan tercatat</small></article>
    </div>
    <section className="panel employee-section" id="slip-gaji">
      <span className="eyebrow">PENGGAJIAN</span><h2>Slip gaji saya</h2>
      <p className="muted">Slip gaji yang sudah ditandai dibayar oleh Owner atau HR.</p>
      {payrollSlips.length===0?<p className="muted">Belum ada slip gaji yang tersedia.</p>:<div className="employee-history-list">{payrollSlips.map(s=><article className="employee-history-item employee-payroll-slip" key={s.payroll_run_id}>
        <div><strong>{dateLabel(s.period_start)} – {dateLabel(s.period_end)}</strong><small>Status: Dibayar</small><small>Gaji pokok {moneyLabel(s.base_salary)} · Tunjangan {moneyLabel(s.additions)}</small><small>Potongan {moneyLabel(s.deductions)}</small></div>
        <div className="employee-history-meta"><strong>{moneyLabel(s.net_amount)}</strong><small>Take home pay</small></div>
      </article>)}</div>}
    </section>
    <section className="panel employee-section" id="kehadiran">
      <div className="employee-section-heading"><div><span className="eyebrow">ABSENSI</span><h2>Kehadiran hari ini</h2><p className="muted">{dateLabel(today)} · Waktu Indonesia Barat</p></div><span className="employee-live-dot">Hari ini</span></div>
      <div className="employee-attendance-state">
        <div><span>Jam masuk</span><strong>{timeLabel(todayRecord?.check_in_at||null)}</strong></div>
        <div><span>Jam pulang</span><strong>{timeLabel(todayRecord?.check_out_at||null)}</strong></div>
        <div><span>Status</span><strong>{todayRecord?(attendanceStatuses[todayRecord.attendance_status]||todayRecord.attendance_status):"Belum absen"}</strong></div>
      </div>
      {!todayRecord?<div className="employee-action-area"><label>Catatan check-in <span>(opsional)</span><input className="input" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: mulai kerja di cabang Bekasi"/></label><button className="btn" type="button" disabled={busy} onClick={checkIn}>{busy?"Memproses…":"Check-in sekarang"}</button></div>:
      !todayRecord.check_out_at?<div className="employee-action-area"><p className="muted">Jangan lupa check-out saat selesai bekerja.</p><button className="btn" type="button" disabled={busy} onClick={checkOut}>{busy?"Memproses…":"Check-out sekarang"}</button></div>:
      <p className="employee-complete">✓ Kehadiran hari ini sudah lengkap.</p>}
    </section>
    <section className="panel employee-section" id="pengajuan">
      <span className="eyebrow">PENGAJUAN</span><h2>Ajukan izin atau cuti</h2><p className="muted">Isi pengajuan dengan benar. HR akan meninjau dan memperbarui statusnya.</p>
      <form className="form employee-leave-form" onSubmit={requestLeave}>
        <label>Jenis pengajuan<select className="input" value={leaveType} onChange={e=>setLeaveType(e.target.value as typeof leaveType)}>{Object.entries(leaveTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <div className="sales-form-grid"><label>Tanggal mulai<input className="input" type="date" required min={today} value={starts} onChange={e=>{setStarts(e.target.value);if(ends<e.target.value)setEnds(e.target.value);}}/></label><label>Tanggal selesai<input className="input" type="date" required min={starts>today?starts:today} value={ends} onChange={e=>setEnds(e.target.value)}/></label></div>
        <label>Alasan pengajuan<textarea className="input" rows={3} required minLength={3} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Jelaskan alasan pengajuan secara singkat"/></label>
        <div className="employee-form-footer"><small>Pengajuan tidak otomatis disetujui. Tunggu keputusan HR.</small><button className="btn" type="submit" disabled={busy}>{busy?"Mengirim…":"Kirim pengajuan"}</button></div>
      </form>
    </section>
    <section className="panel employee-section" id="riwayat">
      <span className="eyebrow">AKTIVITAS SAYA</span><h2>Riwayat kehadiran</h2>
      {attendance.length===0?<p className="muted">Belum ada catatan kehadiran.</p>:<div className="employee-history-list">{attendance.map(a=><article className="employee-history-item" key={a.id}><div><strong>{dateLabel(a.attendance_date)}</strong><small>{a.note||"Tidak ada catatan"}</small></div><div className="employee-history-meta"><strong>{attendanceStatuses[a.attendance_status]||a.attendance_status}</strong><small>Masuk {timeLabel(a.check_in_at)} · Pulang {timeLabel(a.check_out_at)}</small></div></article>)}</div>}
      <h2 className="employee-subheading">Riwayat izin & cuti</h2>
      {leaveRequests.length===0?<p className="muted">Belum ada pengajuan.</p>:<div className="employee-history-list">{leaveRequests.map(l=><article className="employee-history-item" key={l.id}><div><strong>{leaveTypes[l.leave_type]||l.leave_type}</strong><small>{dateLabel(l.starts_on)} – {dateLabel(l.ends_on)}</small><small>{l.reason}</small></div><div className="employee-history-meta"><span className={"employee-leave-status status-"+l.status}>{leaveStatuses[l.status]||l.status}</span><small>{l.reviewer_note?("Catatan HR: "+l.reviewer_note):"Dibuat "+dateLabel(l.created_at.slice(0,10))}</small></div></article>)}</div>}
    </section>
    <section className="panel employee-section" id="profil">
      <span className="eyebrow">AKUN & BANTUAN</span><h2>Informasi akun</h2><p className="muted">Data profil kerja dikelola oleh Owner atau HR. Jika ada nama, jabatan, nomor telepon, atau status yang keliru, hubungi HR agar diperbarui dari data karyawan.</p>
    </section>
  </div>;
}
