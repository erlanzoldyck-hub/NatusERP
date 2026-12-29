"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { manageEmployeeAuth } from "../actions";

export function EmployeeAccountControls({ organizationId, employeeId, employeeCode, enabled, hasAccount, canManage, schemaReady }: {
  organizationId: string; employeeId: string; employeeCode: string | null;
  enabled: boolean; hasAccount: boolean; canManage: boolean; schemaReady: boolean;
}) {
  const router = useRouter();
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState(false);
  const needsPassword = !hasAccount || enabled;
  async function run(operation:"provision"|"reset"|"disable"|"enable") {
    setMessage("");setError(false);
    if ((operation==="provision"||operation==="reset") &&
        (password.length<12||password.length>128||password!==confirmation)) {
      setMessage("Password minimal 12 karakter dan konfirmasi harus sama.");setError(true);return;
    }
    setBusy(true);
    const result=await manageEmployeeAuth(organizationId,employeeId,operation,password);
    setBusy(false);
    if(!result.ok){setMessage(result.error);setError(true);return;}
    setPassword("");setConfirmation("");setMessage(result.message);router.refresh();
  }
  if(!schemaReady) return <span className="muted">Menunggu migrasi DEV</span>;
  if(!canManage) return <span className={enabled?"member-status":"member-status pending"}>{enabled?"Akses aktif":hasAccount?"Dinonaktifkan":"Belum dibuat"}</span>;
  if(!employeeCode) return <span className="muted">Isi ID karyawan dulu</span>;
  return <div style={{minWidth:190,display:"grid",gap:8}}>
    <span className={enabled?"member-status":"member-status pending"}>{enabled?"Akses aktif":hasAccount?"Dinonaktifkan":"Belum dibuat"}</span>
    {needsPassword&&<><input className="input" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} placeholder={hasAccount?"Password baru (min. 12)":"Password awal (min. 12)"}/>
      <input className="input" type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmation} onChange={e=>setConfirmation(e.target.value)} placeholder="Ulangi password"/>
    </>}
    {!hasAccount&&<button type="button" className="btn" disabled={busy} onClick={()=>run("provision")}>{busy?"Memproses…":"Buat akses login"}</button>}
    {hasAccount&&enabled&&<><button type="button" className="btn secondary" disabled={busy} onClick={()=>run("reset")}>{busy?"Memproses…":"Reset password"}</button><button type="button" className="btn secondary" disabled={busy} onClick={()=>run("disable")}>Nonaktifkan akses</button></>}
    {hasAccount&&!enabled&&<button type="button" className="btn" disabled={busy} onClick={()=>run("enable")}>Aktifkan akses</button>}
    {message&&<span role={error?"alert":"status"} className={error?"notice-error":"muted"}>{message}</span>}
  </div>;
}
