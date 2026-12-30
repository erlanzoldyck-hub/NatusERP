"use client";

import { useEffect, useState } from "react";
import { signOutAllSessions, updateMemberProfile, sendMemberPasswordReset } from "../actions";
import { OrganizationManagement } from "./OrganizationManagement";

type Organization={id:string;name:string;slug:string;role:string};
type Props={email:string;initialName:string;notice?:string;error?:string;organizations:Organization[]};

export function SettingsWorkspace({email,initialName,notice,error,organizations}:Props){
  const [section,setSection]=useState<"general"|"organizations"|"help">("general");
  const [theme,setTheme]=useState<"light"|"dark">("light");
  const [language,setLanguage]=useState<"id"|"en">("id");
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    try{
      const savedTheme=localStorage.getItem("natuserp-theme");
      const savedLanguage=localStorage.getItem("natuserp-language");
      const nextTheme=savedTheme==="dark"?"dark":"light";
      setTheme(nextTheme);setLanguage(savedLanguage==="en"?"en":"id");
      document.documentElement.dataset.theme=nextTheme;setReady(true);
    }catch{setReady(true);}
  },[]);
  function changeTheme(value:"light"|"dark"){
    setTheme(value);document.documentElement.dataset.theme=value;
    try{localStorage.setItem("natuserp-theme",value);}catch{}
  }
  function changeLanguage(value:"id"|"en"){
    setLanguage(value);try{localStorage.setItem("natuserp-language",value);}catch{}
  }
  const en=language==="en";
  return <div className="settings-layout">
    <aside className="settings-sidebar" aria-label="Navigasi pengaturan">
      <span className="settings-sidebar-title">PENGATURAN</span>
      <nav className="settings-tabs" role="tablist" aria-label="Kategori pengaturan">
        <button type="button" role="tab" aria-controls="settings-panel" aria-selected={section==="general"} className={section==="general"?"settings-tab active":"settings-tab"} onClick={()=>setSection("general")}><span aria-hidden="true">⚙</span> General</button>
        <button type="button" role="tab" aria-controls="settings-panel" aria-selected={section==="organizations"} className={section==="organizations"?"settings-tab active":"settings-tab"} onClick={()=>setSection("organizations")}><span aria-hidden="true">▣</span> Organisasi</button>
        <button type="button" role="tab" aria-controls="settings-panel" aria-selected={section==="help"} className={section==="help"?"settings-tab active":"settings-tab"} onClick={()=>setSection("help")}><span aria-hidden="true">?</span> Bantuan</button>
      </nav>
      <p className="settings-sidebar-note">Pilih menu di sini. Isi pengaturan tampil di panel sebelah kanan.</p>
    </aside>
    <div className="settings-content" id="settings-panel" role="tabpanel">
    {notice&&<p className="notice-success" role="status">{notice}</p>}
    {error&&<p className="notice-error" role="alert">{error}</p>}
    {section==="organizations"?<OrganizationManagement organizations={organizations}/>:section==="general"?<>
      <section className="panel settings-section">
        <span className="eyebrow">{en?"ACCOUNT":"AKUN"}</span><h2>{en?"Profile":"Profil"}</h2>
        <form action={updateMemberProfile} className="form settings-form">
          <label>{en?"Display name":"Nama tampilan"}<input className="input" name="display_name" defaultValue={initialName} minLength={2} maxLength={80} required/></label>
          <label>{en?"Email address":"Alamat email"}<input className="input" value={email} readOnly/><small className="field-hint">{en?"Email changes require a separate verification flow.":"Perubahan email membutuhkan proses verifikasi terpisah."}</small></label>
          <button className="btn" type="submit">{en?"Save profile":"Simpan profil"}</button>
        </form>
      </section>
      <section className="panel settings-section">
        <span className="eyebrow">{en?"SECURITY":"KEAMANAN"}</span><h2>{en?"Account security":"Keamanan akun"}</h2>
        <p className="muted">{en?"Reset your password using a verified email link.":"Atur ulang password melalui tautan verifikasi yang dikirim ke email akun."}</p>
        <form action={sendMemberPasswordReset}><button className="btn secondary" type="submit">{en?"Send password reset link":"Kirim tautan ubah password"}</button></form>
        <div className="settings-divider"/>
        <strong>{en?"Sign out all sessions":"Akhiri semua sesi login"}</strong>
        <p className="muted">{en?"Use this if you lost a device or suspect an unknown login.":"Gunakan jika perangkat hilang atau ada aktivitas login yang tidak dikenal."}</p>
        <form action={signOutAllSessions}><button className="btn danger" type="submit">{en?"Sign out everywhere":"Keluar dari semua perangkat"}</button></form>
      </section>
      <section className="panel settings-section">
        <span className="eyebrow">{en?"PREFERENCES":"PREFERENSI"}</span><h2>{en?"Appearance and language":"Tampilan dan bahasa"}</h2>
        <label>{en?"Theme":"Tema"}</label><div className="settings-choice-row">
          <button type="button" className={theme==="light"?"btn":"btn secondary"} onClick={()=>changeTheme("light")} disabled={!ready}>{en?"Light":"Terang"}</button>
          <button type="button" className={theme==="dark"?"btn":"btn secondary"} onClick={()=>changeTheme("dark")} disabled={!ready}>{en?"Dark":"Gelap"}</button>
        </div>
        <label>{en?"Language":"Bahasa"}</label><div className="settings-choice-row">
          <button type="button" className={language==="id"?"btn":"btn secondary"} onClick={()=>changeLanguage("id")}>Bahasa Indonesia</button>
          <button type="button" className={language==="en"?"btn":"btn secondary"} onClick={()=>changeLanguage("en")}>English</button>
        </div>
        <p className="field-hint">{en?"Theme and language are saved on this device for now.":"Tema dan bahasa saat ini disimpan di perangkat ini."}</p>
      </section>
    </>:<>
      <section className="panel settings-section" id="pusat-bantuan">
        <span className="eyebrow">BANTUAN</span><h2>{en?"Help center":"Pusat bantuan"}</h2>
        <p className="muted">{en?"Quick answers for common account and workspace questions.":"Panduan singkat untuk pertanyaan umum tentang akun dan workspace."}</p>
        <details className="settings-faq"><summary>Bagaimana cara mengubah password?</summary><p>Buka General → Keamanan akun → Kirim tautan ubah password. Periksa inbox dan folder spam email.</p></details>
        <details className="settings-faq"><summary>Bagaimana cara mengganti tema?</summary><p>Buka General → Tampilan dan bahasa, lalu pilih tema Terang atau Gelap.</p></details>
        <details className="settings-faq"><summary>Bagaimana cara mengelola akses karyawan?</summary><p>Owner atau Admin dapat membuka menu Karyawan untuk mengatur data dan akses sesuai izin organisasi.</p></details>
      </section>
      <section className="panel settings-section" id="kerja-sama"><span className="eyebrow">PARTNER</span><h2>Kerja sama</h2><p className="muted">Untuk peluang integrasi, kemitraan produk, dan kolaborasi bisnis. Kanal pengajuan resmi akan ditampilkan setelah kontak kerja sama diverifikasi.</p><span className="member-status pending">Kanal kerja sama sedang disiapkan</span></section>
      <section className="panel settings-section" id="iklan-promosi"><span className="eyebrow">PROMOSI</span><h2>Iklan & promosi</h2><p className="muted">Informasi program promosi, penempatan iklan, dan penawaran mitra akan tersedia di sini.</p><span className="member-status pending">Belum ada kampanye aktif</span></section>
      <section className="panel settings-section" id="tantangan-masukan"><span className="eyebrow">KOMUNITAS</span><h2>Tantangan & masukan</h2><p className="muted">Ruang untuk tantangan produktivitas, ide fitur, dan masukan pengembangan NatusERP. Fitur pengiriman masukan terhubung akan ditambahkan setelah kanal support resmi siap.</p><span className="member-status pending">Fitur komunitas sedang disiapkan</span></section>
    </>}
    </div>
  </div>;
}
