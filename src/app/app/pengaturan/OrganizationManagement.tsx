"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateOrganization } from "../organization-actions";
import { CreateOrganizationForm } from "../CreateOrganizationForm";
import { BranchAccessManagement } from "./BranchAccessManagement";

type Organization = { id:string; name:string; slug:string; role:string };
type BranchAccess={organizationId:string;branches:{id:string;name:string;address:string|null;is_active:boolean}[];members:{userId:string;role:"manager"|"staff";fullName:string}[];assignments:{userId:string;branchId:string}[]};

export function OrganizationManagement({organizations,english=false,canCreateOrganization=false,branchAccess=[]}:{organizations:Organization[];english?:boolean;canCreateOrganization?:boolean;branchAccess:BranchAccess[]}) {
  const router=useRouter();
  const [editing,setEditing]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function save(formData:FormData) {
    setBusy(true); setMessage("");
    try {
      const result=await updateOrganization(formData);
      setMessage(result.ok?(english?"Organization details updated.":"Informasi organisasi berhasil diperbarui."):result.error);
      if(result.ok){setEditing(null);router.refresh();}
    } catch { setMessage(english?"Changes could not be saved. Please try again.":"Perubahan belum berhasil disimpan. Coba lagi."); }
    finally { setBusy(false); }
  }
  return <section className="panel settings-section" id="organisasi">
    <span className="eyebrow">{english?"BUSINESS WORKSPACE":"WORKSPACE USAHA"}</span>
    <h2>{english?"Organizations":"Organisasi"}</h2>
    <p className="muted">{english?"Manage organizations connected to your account. Only active Owners and Admins can edit organization details.":"Kelola organisasi yang terhubung dengan akunmu. Hanya Owner dan Admin aktif yang dapat mengubah informasi organisasi."}</p>
    {message&&<p className="notice-success" role="status">{message}</p>}
    <div style={{display:"grid",gap:14}}>
      {organizations.map(org=><article key={org.id} className="panel" style={{padding:14}}>
        {editing===org.id?<form action={save} className="form">
          <input type="hidden" name="organization_id" value={org.id}/>
          <label>{english?"Business / company name":"Nama usaha / perusahaan"}<input className="input" name="name" defaultValue={org.name} minLength={2} maxLength={120} required/></label>
          <label>{english?"Organization short code":"Alamat singkat organisasi"}<input className="input" name="slug" defaultValue={org.slug} minLength={3} maxLength={60} pattern="[a-z0-9][a-z0-9-]{1,58}[a-z0-9]" required/></label>
          <p className="field-hint">{english?"Used as the organization code for employee login. Renaming does not delete data.":"Alamat singkat dipakai sebagai kode organisasi untuk proses login karyawan. Perubahan nama atau kode tidak menghapus data."}</p>
          <div className="settings-choice-row"><button className="btn" type="submit" disabled={busy}>{busy?(english?"Saving…":"Menyimpan…"):(english?"Save changes":"Simpan perubahan")}</button><button className="btn secondary" type="button" disabled={busy} onClick={()=>setEditing(null)}>{english?"Cancel":"Batal"}</button></div>
        </form>:<>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",flexWrap:"wrap"}}>
            <div><strong>{org.name}</strong><p className="muted" style={{margin:"5px 0"}}>{org.slug} · {english?"Role":"Peran"}: {org.role}</p></div>
            {["owner","admin"].includes(org.role)?<button className="btn secondary" type="button" onClick={()=>{setMessage("");setEditing(org.id);}}>{english?"Edit organization":"Edit organisasi"}</button>:<span className="member-status pending">{english?"View only":"Hanya lihat"}</span>}
          </div>
        </>}
      </article>)}
    </div>
    {organizations.map(org=>{
      const access=branchAccess.find(item=>item.organizationId===org.id);
      return access?<BranchAccessManagement key={org.id} organizationId={org.id} role={org.role} branches={access.branches} members={access.members} assignments={access.assignments} english={english}/>:null;
    })}
    {canCreateOrganization&&<>
      <div className="settings-divider"/>
      <h3>{english?"Add organization":"Tambah organisasi"}</h3>
      <p className="muted">{english?"Create another business workspace with the same account. You will become its Owner.":"Buat workspace usaha lain dengan akun yang sama. Kamu otomatis menjadi Owner organisasi baru."}</p>
      <CreateOrganizationForm/>
    </>}
  </section>;
}
