"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createLeaveRequest, reviewLeaveRequest, saveAttendanceRecord } from "../actions";

type Employee = { id: string; full_name: string; employee_code: string | null };
type Attendance = { id: string; attendance_date: string; attendance_status: string; check_in_at: string | null; check_out_at: string | null; note: string | null; employees?: { full_name?: string }[] | null };
type Leave = { id: string; leave_type: string; starts_on: string; ends_on: string; reason: string; status: string; reviewer_note: string | null; employees?: { full_name?: string }[] | null };
const dateLabel = (v: string) => new Date(v + (v.length === 10 ? "T00:00:00" : "")).toLocaleString("id-ID", { dateStyle: "medium", ...(v.length > 10 ? { timeStyle: "short" as const } : {}) });
const statusLabel: Record<string,string> = { present:"Hadir", late:"Terlambat", sick:"Sakit", permission:"Izin", absent:"Tidak hadir", holiday:"Libur", pending:"Menunggu", approved:"Disetujui", rejected:"Ditolak", cancelled:"Dibatalkan" };
const typeLabel: Record<string,string> = { annual:"Cuti tahunan", sick:"Sakit", permission:"Izin", maternity:"Cuti melahirkan", unpaid:"Cuti tanpa upah", other:"Lainnya" };

export function AttendanceWorkspace({ organizationId, employees, attendance, leaveRequests, schemaReady }: {
  organizationId: string; employees: Employee[]; attendance: Attendance[]; leaveRequests: Leave[]; schemaReady: boolean;
}) {
  const router = useRouter();
  const [employeeId,setEmployeeId]=useState(employees[0]?.id || "");
  const [day,setDay]=useState(()=>{const now=new Date();return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);});
  const [status,setStatus]=useState<"present"|"late"|"sick"|"permission"|"absent"|"holiday">("present");
  const [checkIn,setCheckIn]=useState("");
  const [checkOut,setCheckOut]=useState("");
  const [note,setNote]=useState("");
  const [leaveType,setLeaveType]=useState<"annual"|"sick"|"permission"|"maternity"|"unpaid"|"other">("annual");
  const [starts,setStarts]=useState(day),[ends,setEnds]=useState(day),[reason,setReason]=useState("");
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function saveAttendance(e:React.FormEvent){e.preventDefault();setBusy(true);const r=await saveAttendanceRecord(organizationId,{employeeId,attendanceDate:day,status,checkInAt:checkIn||undefined,checkOutAt:checkOut||undefined,note});setMessage(r.ok?"Absensi berhasil disimpan.":r.error);if(r.ok){setCheckIn("");setCheckOut("");setNote("");router.refresh()}setBusy(false)}
  async function submitLeave(e:React.FormEvent){e.preventDefault();setBusy(true);const r=await createLeaveRequest(organizationId,{employeeId,leaveType,startsOn:starts,endsOn:ends,reason});setMessage(r.ok?"Pengajuan izin/cuti berhasil dicatat.":r.error);if(r.ok){setReason("");router.refresh()}setBusy(false)}
  async function review(id:string,decision:"approved"|"rejected"){setBusy(true);const r=await reviewLeaveRequest(organizationId,id,decision);setMessage(r.ok?"Keputusan pengajuan berhasil disimpan.":r.error);if(r.ok)router.refresh();setBusy(false)}
  return <div className="sales-workspace">
    {!schemaReady&&<p className="notice-error" role="alert">Modul absensi menunggu migrasi database DEV. Data belum bisa disimpan.</p>}
    {message&&<p className="notice-success" role="status">{message}</p>}
    <div className="sales-summary-grid">
      <article className="sales-summary"><span>Catatan absensi</span><strong>{attendance.length}</strong></article>
      <article className="sales-summary"><span>Pengajuan menunggu</span><strong>{leaveRequests.filter(x=>x.status==="pending").length}</strong></article>
    </div>
    <section className="panel">
      <h2>Catat absensi</h2>
      <p className="muted">Pencatatan manual oleh Owner, Admin, HR, atau Manajer yang berwenang.</p>
      {employees.length===0?<p className="muted">Tambahkan data karyawan terlebih dahulu.</p>:<form className="form" onSubmit={saveAttendance}>
        <label>Karyawan<select className="input" value={employeeId} onChange={e=>setEmployeeId(e.target.value)}>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}{e.employee_code?" · "+e.employee_code:""}</option>)}</select></label>
        <div className="sales-form-grid">
          <label>Tanggal<input className="input" type="date" required value={day} onChange={e=>setDay(e.target.value)}/></label>
          <label>Status<select className="input" value={status} onChange={e=>setStatus(e.target.value as typeof status)}>{Object.entries(statusLabel).filter(([k])=>["present","late","sick","permission","absent","holiday"].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>Jam masuk<input className="input" type="datetime-local" value={checkIn} onChange={e=>setCheckIn(e.target.value)} /></label>
          <label>Jam pulang<input className="input" type="datetime-local" value={checkOut} onChange={e=>setCheckOut(e.target.value)} /></label>
        </div>
        <label>Catatan (opsional)<input className="input" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Contoh: datang setelah izin dokter"/></label>
        <button className="btn" disabled={busy||!employeeId||!schemaReady}>Simpan absensi</button>
      </form>}
    </section>
    <section className="panel">
      <h2>Catat izin dan cuti</h2>
      <p className="muted">Karyawan dapat mengajukan izin atau cuti melalui Portal Karyawan. HR/Owner meninjau pengajuan dan memperbarui statusnya di sini.</p>
      {employees.length===0?<p className="muted">Belum ada karyawan.</p>:<form className="form" onSubmit={submitLeave}>
        <label>Karyawan<select className="input" value={employeeId} onChange={e=>setEmployeeId(e.target.value)}>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select></label>
        <label>Jenis pengajuan<select className="input" value={leaveType} onChange={e=>setLeaveType(e.target.value as typeof leaveType)}>{Object.entries(typeLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <div className="sales-form-grid"><label>Mulai<input className="input" type="date" required value={starts} onChange={e=>setStarts(e.target.value)}/></label><label>Sampai<input className="input" type="date" required min={starts} value={ends} onChange={e=>setEnds(e.target.value)}/></label></div>
        <label>Alasan<textarea className="input" required minLength={3} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)} rows={3}/></label>
        <button className="btn" disabled={busy||!employeeId||!schemaReady}>Simpan pengajuan</button>
      </form>}
    </section>
    <section className="panel">
      <h2>Riwayat absensi</h2>
      {attendance.length===0?<p className="muted">Belum ada catatan absensi.</p>:attendance.map(a=><article className="sales-record attendance-history-record" key={a.id}>
        <div className="sales-record-item"><strong>{a.employees?.[0]?.full_name||"Karyawan"}</strong><span>{dateLabel(a.attendance_date)}</span></div>
        <div className="sales-record-item"><span>Status</span><strong>{statusLabel[a.attendance_status]||a.attendance_status}</strong></div>
        <div className="sales-record-item"><span>Masuk</span><strong>{a.check_in_at?dateLabel(a.check_in_at):"—"}</strong></div>
        <div className="sales-record-item"><span>Pulang</span><strong>{a.check_out_at?dateLabel(a.check_out_at):"—"}</strong></div>
        {a.note&&<p className="muted">{a.note}</p>}
      </article>)}
    </section>
    <section className="panel">
      <h2>Pengajuan izin & cuti</h2>
      {leaveRequests.length===0?<p className="muted">Belum ada pengajuan.</p>:leaveRequests.map(l=><article className="sales-record leave-review-record" key={l.id}>
        <div className="sales-record-item"><strong>{l.employees?.[0]?.full_name||"Karyawan"}</strong><strong>{statusLabel[l.status]||l.status}</strong></div>
        <div className="sales-record-item"><span>{typeLabel[l.leave_type]||l.leave_type}</span><span>{dateLabel(l.starts_on)} – {dateLabel(l.ends_on)}</span></div>
        <p>{l.reason}</p>{l.reviewer_note&&<p className="muted">Catatan: {l.reviewer_note}</p>}
        {l.status==="pending"&&<div className="sales-form-grid"><button type="button" className="btn" disabled={busy||!schemaReady} onClick={()=>review(l.id,"approved")}>Setujui</button><button type="button" className="btn secondary" disabled={busy||!schemaReady} onClick={()=>review(l.id,"rejected")}>Tolak</button></div>}
      </article>)}
    </section>
  </div>;
}
