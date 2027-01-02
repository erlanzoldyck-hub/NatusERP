"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveEmployee, updateEmployee } from "../actions";
import { EmployeeAccountControls } from "./EmployeeAccountControls";

type Employee = {
  id: string; employee_code: string | null; full_name: string; job_title: string | null;
  phone: string | null; employment_status: string; joined_on: string | null;
  base_salary: number | string; fixed_allowance: number | string;
  bpjs_health_enabled: boolean; bpjs_employment_enabled: boolean; ptkp_status: string;
  auth_user_id: string | null; auth_enabled: boolean;
};
const money = (v: number | string) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(v) || 0);
const formatRupiahInput = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return digits ? new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(Number(digits)) : "";
};
const parseRupiahInput = (value: string) => Number(value.replace(/\D/g, "")) || 0;
const employmentLabel: Record<string,string> = { active:"Aktif", contract:"Kontrak", inactive:"Tidak aktif" };

export function EmployeeWorkspace({ organizationId, branchId, role, employees, authSchemaReady, organizationSlug }: { organizationId: string; branchId: string; role: string; employees: Employee[]; authSchemaReady: boolean; organizationSlug: string }) {
  const router = useRouter();
  const canEdit = ["owner","admin","hr"].includes(role);
  const [code,setCode]=useState(""),[name,setName]=useState(""),[title,setTitle]=useState(""),[phone,setPhone]=useState("");
  const [status,setStatus]=useState("active"),[joined,setJoined]=useState(""),[salary,setSalary]=useState("");
  const [allowance,setAllowance]=useState("0"),[health,setHealth]=useState(true),[employment,setEmployment]=useState(true);
  const [ptkp,setPtkp]=useState("TK/0"),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[messageError,setMessageError]=useState(false);
  const [search,setSearch]=useState(""),[filter,setFilter]=useState("all");
  const [editingId,setEditingId]=useState<string|null>(null);
  const visible = employees.filter(e => {
    const q = search.trim().toLowerCase();
    return (!q || [e.full_name,e.employee_code||"",e.job_title||""].some(v=>v.toLowerCase().includes(q))) &&
      (filter==="all" || e.employment_status===filter);
  });
  async function submit(e:React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage(""); setMessageError(false);
    try {
      const payload={employeeCode:code,fullName:name,jobTitle:title,phone,employmentStatus:status,joinedOn:joined||null,baseSalary:parseRupiahInput(salary),fixedAllowance:parseRupiahInput(allowance),bpjsHealthEnabled:health,bpjsEmploymentEnabled:employment,ptkpStatus:ptkp};
      const result=editingId?await updateEmployee(organizationId,editingId,payload):await saveEmployee(organizationId,branchId,payload);
      setMessage(result.ok?"Data karyawan tersimpan.":result.error); setMessageError(!result.ok);
      if(result.ok){setEditingId(null);setCode("");setName("");setTitle("");setPhone("");setJoined("");setSalary("");setAllowance("0");setStatus("active");setPtkp("TK/0");setHealth(true);setEmployment(true);router.refresh();}
    } catch { setMessage("Data karyawan belum berhasil disimpan. Periksa koneksi lalu coba lagi."); setMessageError(true); }
    finally { setBusy(false); }
  }
  return <div className="sales-workspace">
    <p className="muted">Kode organisasi untuk login ID karyawan: <strong>{organizationSlug}</strong>. Berikan kode ini bersama ID karyawan kepada anggota tim yang sudah dibuatkan akses.</p>
    <div className="sales-summary-grid">
      <article className="sales-summary"><span>Total karyawan</span><strong>{employees.length}</strong></article>
      <article className="sales-summary"><span>Status aktif</span><strong>{employees.filter(e=>e.employment_status==="active").length}</strong></article>
      <article className="sales-summary"><span>Kontrak</span><strong>{employees.filter(e=>e.employment_status==="contract").length}</strong></article>
    </div>
    {canEdit&&<section className="panel"><h2>{editingId?"Edit data karyawan":"Tambah karyawan"}</h2>{editingId&&<p className="muted">Perubahan data berlaku untuk profil karyawan. Riwayat payroll yang sudah dibuat tetap mengikuti data saat payroll diproses.</p>}<form className="form" onSubmit={submit}>
      <label>Nama lengkap<input className="input" required minLength={2} maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="sales-form-grid">
        <label>Kode karyawan<input className="input" maxLength={60} value={code} onChange={e=>setCode(e.target.value)}/></label>
        <label>Jabatan<input className="input" maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label>Nomor telepon<input className="input" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)}/></label>
        <label>Tanggal bergabung<input className="input" type="date" value={joined} onChange={e=>setJoined(e.target.value)}/></label>
        <label>Status<select className="input" value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Aktif</option><option value="inactive">Tidak aktif</option><option value="contract">Kontrak</option></select></label>
      </div>
      <h3>Penggajian & tunjangan</h3>
      <div className="sales-form-grid">
        <label>Gaji pokok per bulan (Rp)<input className="input" type="text" inputMode="numeric" autoComplete="off" placeholder="Contoh: 5.000.000" required value={salary} onChange={e=>setSalary(formatRupiahInput(e.target.value))}/></label>
        <label>Tunjangan tetap per bulan (Rp)<input className="input" type="text" inputMode="numeric" autoComplete="off" placeholder="Contoh: 500.000" value={allowance} onChange={e=>setAllowance(formatRupiahInput(e.target.value))}/></label>
        <label>Status PTKP<select className="input" value={ptkp} onChange={e=>setPtkp(e.target.value)}>{["TK/0","TK/1","TK/2","TK/3","K/0","K/1","K/2","K/3"].map(v=><option key={v}>{v}</option>)}</select></label>
      </div>
      <label><input type="checkbox" checked={health} onChange={e=>setHealth(e.target.checked)}/> Terdaftar BPJS Kesehatan</label>
      <label><input type="checkbox" checked={employment} onChange={e=>setEmployment(e.target.checked)}/> Terdaftar BPJS Ketenagakerjaan</label>
      <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="btn" disabled={busy||salary===""}>{busy?"Menyimpan…":editingId?"Simpan perubahan":"Simpan karyawan"}</button>{editingId&&<button type="button" className="btn secondary" disabled={busy} onClick={()=>{setEditingId(null);setCode("");setName("");setTitle("");setPhone("");setJoined("");setSalary("");setAllowance("0");setStatus("active");setPtkp("TK/0");setHealth(true);setEmployment(true);}}>Batal edit</button>}</div>
    </form></section>}
    {message&&<p className={messageError?"notice-error":"notice-success"} role="status">{message}</p>}
    <section className="panel" style={{minWidth:0,maxWidth:"100%"}}>
      <div className="section-heading"><div><span className="eyebrow">DATA TIM</span><h2>Daftar karyawan</h2></div></div>
      <div className="sales-form-grid">
        <label>Cari nama, kode, atau jabatan<input className="input" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari karyawan…"/></label>
        <label>Filter status<select className="input" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Semua status</option><option value="active">Aktif</option><option value="contract">Kontrak</option><option value="inactive">Tidak aktif</option></select></label>
      </div>
      {visible.length===0?<p className="muted">Tidak ada karyawan yang cocok dengan pencarian.</p>:<div aria-label="Tabel karyawan, geser ke samping untuk melihat semua kolom" role="region" tabIndex={0} style={{display:"block",width:"100%",maxWidth:"100%",minWidth:0,overflowX:"auto",overscrollBehaviorX:"contain",WebkitOverflowScrolling:"touch",marginTop:14,borderRadius:10}}>
        <table style={{width:"100%",minWidth:820,borderCollapse:"collapse",textAlign:"left",fontSize:13}}>
          <thead><tr style={{background:"var(--surface-soft)"}}>{["Karyawan","Jabatan","Status","Gaji pokok","Tunjangan","Akses login"].map(label=><th key={label} style={{padding:12,whiteSpace:"nowrap"}}>{label}</th>)}</tr></thead>
          <tbody>{visible.map(e=><tr key={e.id} style={{borderTop:"1px solid var(--line)"}}>
            <td style={{padding:12,minWidth:170}}><strong>{e.full_name}</strong><div className="muted">{e.employee_code||"Belum ada kode"} · {e.phone||"Tanpa telepon"}</div></td>
            <td style={{padding:12,whiteSpace:"nowrap"}}>{e.job_title||"Belum diisi"}</td>
            <td style={{padding:12,whiteSpace:"nowrap"}}><span className="member-status">{employmentLabel[e.employment_status]||e.employment_status}</span></td>
            <td style={{padding:12,whiteSpace:"nowrap"}}>{money(e.base_salary)}</td>
            <td style={{padding:12,whiteSpace:"nowrap"}}>{money(e.fixed_allowance)}</td>
            <td style={{padding:12,minWidth:210}}><div style={{display:"grid",gap:8}}><button type="button" className="btn secondary" onClick={()=>{setEditingId(e.id);setCode(e.employee_code||"");setName(e.full_name);setTitle(e.job_title||"");setPhone(e.phone||"");setStatus(e.employment_status);setJoined(e.joined_on||"");setSalary(formatRupiahInput(String(e.base_salary)));setAllowance(formatRupiahInput(String(e.fixed_allowance)));setHealth(e.bpjs_health_enabled);setEmployment(e.bpjs_employment_enabled);setPtkp(e.ptkp_status||"TK/0");setMessage("");setMessageError(false);window.scrollTo({top:0,behavior:"smooth"});}}>Edit data</button><EmployeeAccountControls organizationId={organizationId} employeeId={e.id} employeeCode={e.employee_code} enabled={e.auth_enabled} hasAccount={Boolean(e.auth_user_id)} canManage={["owner","admin"].includes(role)} schemaReady={authSchemaReady}/></div></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {visible.length>0&&<p className="muted" style={{fontSize:12,marginTop:8}}>Geser tabel ke kiri atau kanan untuk melihat semua kolom.</p>}
      <p className="muted" style={{marginTop:12}}>Informasi kompensasi hanya dapat diakses Owner, Admin, dan HR. Akses login menggunakan ID karyawan dan kode organisasi. Password awal serta reset dikelola Owner/Admin; password tidak pernah ditampilkan kembali.</p>
    </section>
  </div>;
}
