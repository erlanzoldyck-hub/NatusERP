"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { employeeCheckIn, employeeCheckOut, employeeRequestLeave } from "./actions";

type Profile = { organization_id: string; employee_id: string; employee_code: string | null; full_name: string; job_title: string | null; phone: string | null; employment_status: string; joined_on: string | null };
type Attendance = { id: string; attendance_date: string; attendance_status: string; check_in_at: string | null; check_out_at: string | null; note: string | null };
type Leave = { id: string; leave_type: string; starts_on: string; ends_on: string; reason: string; status: string; reviewer_note: string | null; created_at: string };
const leaveTypes: Record<string,string> = { annual:"Cuti tahunan", sick:"Sakit", permission:"Izin", maternity:"Cuti melahirkan", unpaid:"Cuti tanpa upah", other:"Lainnya" };
const leaveStatuses: Record<string,string> = { pending:"Menunggu HR", approved:"Disetujui", rejected:"Ditolak", cancelled:"Dibatalkan" };
const attendanceStatuses: Record<string,string> = { present:"Hadir", late:"Terlambat", sick:"Sakit", permission:"Izin", absent:"Tidak hadir", holiday:"Libur" };
const dateLabel = (v:string) => new Date(v+"T00:00:00").toLocaleDateString("id-ID",{dateStyle:"medium"});
const timeLabel = (v:string|null) => v ? new Date(v).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}) : "—";

export function EmployeePortal({ profile, attendance, leaveRequests, today }: {
  profile: Profile; attendance: Attendance[]; leaveRequests: Leave[]; today: string;
}) {
  const router=useRouter();
  const [note,setNote]=useState("");
  const [leaveType,setLeaveType]=useState<"annual"|"sick"|"permission"|"maternity"|"unpaid"|"other">("annual");
  const [starts,setStarts]=useState(today),[ends,setEnds]=useState(today),[reason,setReason]=useState("");
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[isError,setIsError]=useState(false);
  const todayRecord=attendance.find(a=>a.attendance_date===today);
  async function checkIn(){setBusy(true);const r=await employeeCheckIn(note);setBusy(false);setMessage(r.ok?r.message:r.error);setIsError(!r.ok);if(r.ok){setNote("");router.refresh();}}
  async function checkOut(){setBusy(true);const r=await employeeCheckOut();setBusy(false);setMessage(r.ok?r.message:r.error);setIsError(!r.ok);if(r.ok)router.refresh();}
  async function requestLeave(e:React.FormEvent){e.preventDefault();setBusy(true);const r=await employeeRequestLeave({leaveType,startsOn:starts,endsOn:ends,reason});setBusy(false);setMessage(r.ok?r.message:r.error);setIsError(!r.ok);if(r.ok){setReason("");router.refresh();}}
  return <div className="sales-workspace">
    {message&&<p className={isError?"notice-error":"notice-success"} role={isError?"alert":"status"}>{message}</p>}
    <div className="sales-summary-grid">
      <article className="sales-summary"><span>ID Karyawan</span><strong>{profile.employee_code||"—"}</strong></article>
      <article className="sales-summary"><span>Status kerja</span><strong>{profile.employment_status==="active"?"Aktif":profile.employment_status==="contract"?"Kontrak":profile.employment_status}</strong></article>
    </div>
    <section className="panel">
      <span className="eyebrow">KEHADIRAN HARI INI</span><h2>{dateLabel(today)}</h2>
      {todayRecord?<div className="sales-form-grid">
        <div className="sales-summary"><span>Check-in</span><strong>{timeLabel(todayRecord.check_in_at)}</strong></div>
        <div className="sales-summary"><span>Check-out</span><strong>{timeLabel(todayRecord.check_out_at)}</strong></div>
      </div>:<p className="muted">Kamu belum mencatat kehadiran hari ini.</p>}
      {!todayRecord?<div className="form"><label>Catatan (opsional)<input className="input" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: mulai kerja dari lokasi cabang"/></label><button className="btn" type="button" disabled={busy} onClick={checkIn}>Check-in sekarang</button></div>:
        !todayRecord.check_out_at?<button className="btn" type="button" disabled={busy} onClick={checkOut}>Check-out sekarang</button>:
        <p className="member-status">Kehadiran hari ini sudah lengkap.</p>}
    </section>
    <section className="panel">
      <h2>Ajukan izin atau cuti</h2>
      <p className="muted">Pengajuan akan dikirim ke HR untuk ditinjau.</p>
      <form className="form" onSubmit={requestLeave}>
        <label>Jenis pengajuan<select className="input" value={leaveType} onChange={e=>setLeaveType(e.target.value as typeof leaveType)}>{Object.entries(leaveTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <div className="sales-form-grid"><label>Mulai<input className="input" type="date" required value={starts} onChange={e=>setStarts(e.target.value)}/></label><label>Sampai<input className="input" type="date" required min={starts} value={ends} onChange={e=>setEnds(e.target.value)}/></label></div>
        <label>Alasan<textarea className="input" rows={3} required minLength={3} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <button className="btn" type="submit" disabled={busy}>Kirim pengajuan</button>
      </form>
    </section>
    <section className="panel">
      <h2>Riwayat kehadiran</h2>
      {attendance.length===0?<p className="muted">Belum ada catatan kehadiran.</p>:attendance.map(a=><article className="sales-record" key={a.id}>
        <div className="sales-record-item"><strong>{dateLabel(a.attendance_date)}</strong><strong>{attendanceStatuses[a.attendance_status]||a.attendance_status}</strong></div>
        <div className="sales-record-item"><span>Masuk {timeLabel(a.check_in_at)}</span><span>Pulang {timeLabel(a.check_out_at)}</span></div>
        {a.note&&<p className="muted">{a.note}</p>}
      </article>)}
    </section>
    <section className="panel">
      <h2>Riwayat izin & cuti</h2>
      {leaveRequests.length===0?<p className="muted">Belum ada pengajuan.</p>:leaveRequests.map(l=><article className="sales-record" key={l.id}>
        <div className="sales-record-item"><strong>{leaveTypes[l.leave_type]||l.leave_type}</strong><strong>{leaveStatuses[l.status]||l.status}</strong></div>
        <div className="sales-record-item"><span>{dateLabel(l.starts_on)} – {dateLabel(l.ends_on)}</span><span>{new Date(l.created_at).toLocaleDateString("id-ID",{dateStyle:"medium"})}</span></div>
        <p>{l.reason}</p>{l.reviewer_note&&<p className="muted">Catatan HR: {l.reviewer_note}</p>}
      </article>)}
    </section>
  </div>;
}
