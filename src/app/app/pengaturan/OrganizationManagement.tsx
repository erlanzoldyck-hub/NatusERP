"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateOrganization } from "../organization-actions";
import { CreateOrganizationForm } from "../CreateOrganizationForm";

type Organization = { id:string; name:string; slug:string; role:string };

export function OrganizationManagement({organizations}:{organizations:Organization[]}) {
  const router=useRouter();
  const [editing,setEditing]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function save(formData:FormData) {
    setBusy(true); setMessage("");
    try {
      const result=await updateOrganization(formData);
      setMessage(result.ok?"Informasi organisasi berhasil diperbarui.":result.error);
      if(result.ok){setEditing(null);router.refresh();}
    } catch { setMessage("Perubahan belum berhasil disimpan. Coba lagi."); }
    finally { setBusy(false); }
  }
  return <section className="panel settings-section" id="organisasi">
    <span className="eyebrow">WORKSPACE USAHA</span>
    <h2>Organisasi</h2>
    <p className="muted">Kelola organisasi yang terhubung dengan akunmu. Hanya Owner dan Admin aktif yang dapat mengubah informasi organisasi.</p>
    {message&&<p className="notice-success" role="status">{message}</p>}
    <div style={{display:"grid",gap:14}}>
      {organizations.map(org=><article key={org.id} className="panel" style={{padding:14}}>
        {editing===org.id?<form action={save} className="form">
          <input type="hidden" name="organization_id" value={org.id}/>
          <label>Nama usaha / perusahaan<input className="input" name="name" defaultValue={org.name} minLength={2} maxLength={120} required/></label>
          <label>Alamat singkat organisasi<input className="input" name="slug" defaultValue={org.slug} minLength={3} maxLength={60} pattern="[a-z0-9][a-z0-9-]{1,58}[a-z0-9]" required/></label>
          <p className="field-hint">Alamat singkat dipakai sebagai kode organisasi untuk proses login karyawan. Perubahan nama atau kode tidak menghapus data.</p>
          <div className="settings-choice-row"><button className="btn" type="submit" disabled={busy}>{busy?"Menyimpan…":"Simpan perubahan"}</button><button className="btn secondary" type="button" disabled={busy} onClick={()=>setEditing(null)}>Batal</button></div>
        </form>:<>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"flex-start",flexWrap:"wrap"}}>
            <div><strong>{org.name}</strong><p className="muted" style={{margin:"5px 0"}}>{org.slug} · Peran: {org.role}</p></div>
            {["owner","admin"].includes(org.role)?<button className="btn secondary" type="button" onClick={()=>{setMessage("");setEditing(org.id);}}>Edit organisasi</button>:<span className="member-status pending">Hanya lihat</span>}
          </div>
        </>}
      </article>)}
    </div>
    <div className="settings-divider"/>
    <h3>Tambah organisasi</h3>
    <p className="muted">Buat workspace usaha lain dengan akun yang sama. Kamu otomatis menjadi Owner organisasi baru.</p>
    <CreateOrganizationForm/>
  </section>;
}
