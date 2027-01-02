"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { assignMemberToBranch, createBranch, removeMemberFromBranch } from "../organization-actions";

type Branch={id:string;name:string;address:string|null;is_active:boolean};
type Member={userId:string;role:"manager"|"staff";fullName:string};
type Assignment={userId:string;branchId:string};

export function BranchAccessManagement({
  organizationId,role,branches,members,assignments,english=false
}:{organizationId:string;role:string;branches:Branch[];members:Member[];assignments:Assignment[];english?:boolean}) {
  const router=useRouter();
  const [selectedMember,setSelectedMember]=useState("");
  const [selectedBranch,setSelectedBranch]=useState("");
  const [branchName,setBranchName]=useState("");
  const [branchAddress,setBranchAddress]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [isError,setIsError]=useState(false);
  const canAssign=["owner","admin","hr"].includes(role);
  const canCreate=["owner","admin"].includes(role);
  if(!canAssign)return null;

  async function run(action:()=>Promise<{ok:true}|{ok:false;error:string}>,success:string):Promise<boolean> {
    setBusy(true);setMessage("");setIsError(false);
    try {
      const result=await action();
      if(!result.ok){setMessage(result.error);setIsError(true);return false;}
      setMessage(success);router.refresh();return true;
    } catch {
      setMessage(english?"The change could not be saved. Please try again.":"Perubahan belum berhasil disimpan. Coba lagi.");
      setIsError(true);return false;
    } finally {setBusy(false);}
  }
  function assignmentForm(userId:string,branchId:string) {
    const data=new FormData();data.set("organization_id",organizationId);data.set("user_id",userId);data.set("branch_id",branchId);return data;
  }
  const assigned=(userId:string,branchId:string)=>assignments.some(a=>a.userId===userId&&a.branchId===branchId);
  return <section className="panel settings-section" aria-label={english?"Branch access management":"Pengelolaan akses cabang"}>
    <span className="eyebrow">{english?"BRANCH ACCESS":"AKSES CABANG"}</span>
    <h3>{english?"Branches and member assignments":"Cabang dan penugasan anggota"}</h3>
    <p className="muted">{english?"Managers and Staff only see operational data in branches assigned here. HR can manage assignments but cannot read Sales or Stock data.":"Manager dan Staff hanya dapat melihat data operasional cabang yang ditugaskan di sini. HR dapat mengatur penugasan, tetapi tidak dapat membaca data Penjualan atau Stok."}</p>
    {message&&<p className={isError?"notice-error":"notice-success"} role={isError?"alert":"status"}>{message}</p>}
    <div style={{display:"grid",gap:10,marginTop:14}}>
      <strong>{english?"Branch list":"Daftar cabang"} ({branches.length})</strong>
      {branches.length===0?<p className="muted">{english?"No active branches yet.":"Belum ada cabang."}</p>:branches.map(branch=><article key={branch.id} className="panel" style={{padding:12,margin:0}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center",flexWrap:"wrap"}}>
          <div><strong>{branch.name}</strong>{branch.address&&<p className="muted" style={{marginTop:3}}>{branch.address}</p>}</div>
          <span className={branch.is_active?"member-status active":"member-status pending"}>{branch.is_active?(english?"Active":"Aktif"):(english?"Inactive":"Nonaktif")}</span>
        </div>
      </article>)}
    </div>
    {canCreate&&<div className="settings-divider"/>}
    {canCreate&&<div style={{display:"grid",gap:9}}>
      <strong>{english?"Add a branch":"Tambah cabang"}</strong>
      <label>{english?"Branch name":"Nama cabang"}<input className="input" value={branchName} onChange={e=>setBranchName(e.target.value)} maxLength={120} placeholder={english?"Example: Bekasi Timur":"Contoh: Bekasi Timur"}/></label>
      <label>{english?"Address (optional)":"Alamat (opsional)"}<input className="input" value={branchAddress} onChange={e=>setBranchAddress(e.target.value)} maxLength={240} placeholder={english?"Branch address":"Alamat cabang"}/></label>
      <button type="button" className="btn" disabled={busy||branchName.trim().length<2} onClick={()=>{
        const data=new FormData();data.set("organization_id",organizationId);data.set("name",branchName);data.set("address",branchAddress);
        void run(()=>createBranch(data),english?"Branch created.":"Cabang berhasil dibuat.").then(ok=>{if(ok){setBranchName("");setBranchAddress("");}});
      }}>{english?"Create branch":"Buat cabang"}</button>
    </div>}
    <div className="settings-divider"/>
    <div style={{display:"grid",gap:9}}>
      <strong>{english?"Assign Manager or Staff":"Tugaskan Manager atau Staff"}</strong>
      {members.length===0?<p className="muted">{english?"No active Manager or Staff member accounts are available to assign yet.":"Belum ada akun Manager atau Staff aktif yang bisa ditugaskan."}</p>:<>
        <label>{english?"Member":"Anggota"}
          <select className="input" value={selectedMember} onChange={e=>setSelectedMember(e.target.value)}>
            <option value="">{english?"Select a member":"Pilih anggota"}</option>
            {members.map(member=><option key={member.userId} value={member.userId}>{member.fullName} · {member.role==="manager"?"Manager":"Staff"}</option>)}
          </select>
        </label>
        <label>{english?"Branch":"Cabang"}
          <select className="input" value={selectedBranch} onChange={e=>setSelectedBranch(e.target.value)}>
            <option value="">{english?"Select a branch":"Pilih cabang"}</option>
            {branches.filter(b=>b.is_active).map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>
        <button type="button" className="btn" disabled={busy||!selectedMember||!selectedBranch||assigned(selectedMember,selectedBranch)} onClick={()=>{
          const data=assignmentForm(selectedMember,selectedBranch);
          void run(()=>assignMemberToBranch(data),english?"Member assigned to branch.":"Anggota berhasil ditugaskan ke cabang.");
        }}>{english?"Assign branch":"Tugaskan cabang"}</button>
      </>}
    </div>
    <div className="settings-divider"/>
    <strong>{english?"Current assignments":"Penugasan saat ini"}</strong>
    {assignments.length===0?<p className="muted">{english?"There are no branch assignments yet.":"Belum ada penugasan cabang."}</p>:<div style={{display:"grid",gap:8,marginTop:8}}>
      {assignments.map(assignment=>{
        const member=members.find(m=>m.userId===assignment.userId);
        const branch=branches.find(b=>b.id===assignment.branchId);
        if(!member||!branch)return null;
        return <article key={assignment.userId+"-"+assignment.branchId} className="panel" style={{padding:12,margin:0}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
            <div><strong>{member.fullName}</strong><p className="muted">{member.role==="manager"?"Manager":"Staff"} · {branch.name}</p></div>
            <button type="button" className="btn secondary" disabled={busy} onClick={()=>{
              const data=assignmentForm(assignment.userId,assignment.branchId);
              void run(()=>removeMemberFromBranch(data),english?"Assignment removed.":"Penugasan berhasil dihapus.");
            }}>{english?"Remove":"Hapus"}</button>
          </div>
        </article>;
      })}
    </div>}
  </section>;
}
