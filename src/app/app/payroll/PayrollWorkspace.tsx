"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {createPayrollRun,transitionPayroll} from "../actions";
type Emp={id:string;full_name:string;employee_code:string|null;base_salary:number|string;fixed_allowance:number|string;bpjs_health_enabled:boolean;bpjs_employment_enabled:boolean;ptkp_status:string;employment_status:string};
type Item={additions:string;health:string;employment:string;pph21:string;other:string;employer:string};
type Run={id:string;period_start:string;period_end:string;status:string;total_amount:number|string;payroll_items:any[]};
const money=(v:number|string)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v)||0);
const num=(v:string)=>Number(v||0);
export function PayrollWorkspace({organizationId,role,employees,runs}:{organizationId:string;role:string;employees:Emp[];runs:Run[]}) {
 const router=useRouter(),canCreate=["owner","admin","hr"].includes(role),canApprove=["owner","admin"].includes(role);
 const [start,setStart]=useState(""),[end,setEnd]=useState(""),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[msgError,setMsgError]=useState(false);
 const [selected,setSelected]=useState<string[]>(employees.map(e=>e.id));
 const [items,setItems]=useState<Record<string,Item>>(()=>Object.fromEntries(employees.map(e=>[e.id,{additions:"0",health:"0",employment:"0",pph21:"0",other:"0",employer:"0"}])));
 function update(id:string,key:keyof Item,value:string){setItems(old=>({...old,[id]:{...old[id],[key]:value}}))}
 async function create(e:React.FormEvent){
  e.preventDefault();setBusy(true);setMsg("");setMsgError(false);
  try {
   const payload=employees.filter(x=>selected.includes(x.id)).map(x=>({employeeId:x.id,additions:num(items[x.id]?.additions||"0"),bpjsHealthEmployee:num(items[x.id]?.health||"0"),bpjsEmploymentEmployee:num(items[x.id]?.employment||"0"),pph21:num(items[x.id]?.pph21||"0"),otherDeductions:num(items[x.id]?.other||"0"),employerContributions:num(items[x.id]?.employer||"0")}));
   const r=await createPayrollRun(organizationId,start,end,payload);
   setMsg(r.ok?"Draft payroll berhasil dibuat. Periksa rincian sebelum disetujui.":r.error);setMsgError(!r.ok);
   if(r.ok)router.refresh();
  } catch { setMsg("Draft payroll gagal dibuat. Periksa koneksi lalu coba lagi.");setMsgError(true); }
  finally { setBusy(false); }
 }
 async function change(id:string,status:"approved"|"paid"){
  setBusy(true);setMsg("");setMsgError(false);
  try {
   const r=await transitionPayroll(organizationId,id,status);
   setMsg(r.ok?"Status payroll diperbarui.":r.error);setMsgError(!r.ok);
   if(r.ok)router.refresh();
  } catch { setMsg("Status payroll gagal diperbarui. Periksa koneksi lalu coba lagi.");setMsgError(true); }
  finally { setBusy(false); }
 }
 return <div className="sales-workspace">
 {canCreate&&<section className="panel"><h2>Buat payroll draft</h2><p className="muted">Gaji pokok dan tunjangan tetap diambil dari profil karyawan. Isi komponen variabel dan potongan untuk periode ini.</p><form className="form" onSubmit={create}>
 <div className="sales-form-grid"><label>Periode mulai<input className="input" type="date" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>Periode akhir<input className="input" type="date" required min={start||undefined} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>
 <strong>Pilih karyawan</strong>
 {employees.map(emp=>{const x=items[emp.id]||{additions:"0",health:"0",employment:"0",pph21:"0",other:"0",employer:"0"};const gross=num(String(emp.base_salary))+num(String(emp.fixed_allowance))+num(x.additions);const deductions=num(x.health)+num(x.employment)+num(x.pph21)+num(x.other);return <article className="sales-record payroll-employee-record" key={emp.id}>
 <label className="sales-record-item"><span><input type="checkbox" checked={selected.includes(emp.id)} onChange={v=>setSelected(old=>v.target.checked?[...old,emp.id]:old.filter(id=>id!==emp.id))}/> <b>{emp.full_name}</b> · PTKP {emp.ptkp_status}</span><strong>{money(gross-deductions)}</strong></label>
 <div className="sales-record-item"><span>Gaji pokok</span><strong>{money(emp.base_salary)}</strong></div><div className="sales-record-item"><span>Tunjangan tetap</span><strong>{money(emp.fixed_allowance)}</strong></div>
 {selected.includes(emp.id)&&<div className="sales-form-grid">
 <label>Tambahan/tunjangan variabel (Rp)<input className="input" type="number" min="0" value={x.additions} onChange={e=>update(emp.id,"additions",e.target.value)}/></label>
 <label>BPJS Kesehatan karyawan (Rp)<input className="input" type="number" min="0" value={x.health} onChange={e=>update(emp.id,"health",e.target.value)} disabled={!emp.bpjs_health_enabled}/></label>
 <label>BPJS Ketenagakerjaan karyawan (Rp)<input className="input" type="number" min="0" value={x.employment} onChange={e=>update(emp.id,"employment",e.target.value)} disabled={!emp.bpjs_employment_enabled}/></label>
 <label>PPh 21 (Rp)<input className="input" type="number" min="0" value={x.pph21} onChange={e=>update(emp.id,"pph21",e.target.value)}/></label>
 <label>Potongan lain/kasbon (Rp)<input className="input" type="number" min="0" value={x.other} onChange={e=>update(emp.id,"other",e.target.value)}/></label>
 <label>Kontribusi BPJS perusahaan (Rp)<input className="input" type="number" min="0" value={x.employer} onChange={e=>update(emp.id,"employer",e.target.value)}/></label>
 </div>}
 <p className="muted">Bruto: {money(gross)} · Potongan: {money(deductions)} · Take home pay: {money(gross-deductions)}</p>
 </article>})}
 <p className="muted">PPh 21 dan nominal iuran BPJS saat ini diinput/ditinjau HR berdasarkan aturan dan kelas kepesertaan yang berlaku. Sistem menyimpan rincian terpisah; tidak mengarang tarif pajak otomatis.</p>
 <button className="btn" disabled={busy||selected.length===0||!start||!end}>Buat draft payroll</button></form></section>}
 {msg&&<p className={msgError?"notice-error":"notice-success"} role="status">{msg}</p>}
 <section className="panel"><h2>Riwayat payroll</h2>{runs.length===0?<p className="muted">Belum ada payroll.</p>:runs.map(r=><article className="sales-record payroll-history-record" key={r.id}><div className="sales-record-item"><strong>{r.period_start} – {r.period_end}</strong><strong>{money(r.total_amount)}</strong></div><div className="sales-record-item"><span>Status: {r.status.toUpperCase()} · {r.payroll_items?.length||0} karyawan</span></div>{canApprove&&r.status==="draft"&&<button className="btn secondary sales-open-link" disabled={busy} onClick={()=>change(r.id,"approved")}>Setujui payroll</button>}{canApprove&&r.status==="approved"&&<button className="btn sales-open-link" disabled={busy} onClick={()=>change(r.id,"paid")}>Tandai sudah dibayar</button>}{r.payroll_items?.map((i:any)=><div className="sales-record-item" key={i.id}><span>{i.employees?.full_name||"Karyawan"} · PPh21 {money(i.pph21)} · BPJS {money(Number(i.bpjs_health_employee)+Number(i.bpjs_employment_employee))}</span><strong>{money(i.net_amount)}</strong></div>)}</article>)}</section></div>;
}