"use client";

import { useEffect, useRef, useState } from "react";
import { signOutAllSessions, updateMemberProfile, sendMemberPasswordReset } from "../actions";
import { OrganizationManagement } from "./OrganizationManagement";

type Organization={id:string;name:string;slug:string;role:string};
type BranchAccess={organizationId:string;branches:{id:string;name:string;address:string|null;is_active:boolean}[];members:{userId:string;role:"manager"|"staff";fullName:string}[];assignments:{userId:string;branchId:string}[]};
type Props={email:string;initialName:string;notice?:string;error?:string;organizations:Organization[];canCreateOrganization:boolean;branchAccess:BranchAccess[]};

export function SettingsWorkspace({email,initialName,notice,error,organizations,canCreateOrganization,branchAccess}:Props){
  const [section,setSection]=useState<"general"|"organizations"|"help">("general");
  const [theme,setTheme]=useState<"light"|"dark">("light");
  const [language,setLanguage]=useState<"id"|"en">("id");
  const [ready,setReady]=useState(false);
  const tabs=useRef<Array<HTMLButtonElement|null>>([]);
  useEffect(()=>{
    try{
      const savedTheme=localStorage.getItem("natuserp-theme");
      const savedLanguage=localStorage.getItem("natuserp-language");
      const nextTheme=savedTheme==="dark"?"dark":"light";
      setTheme(nextTheme);setLanguage(savedLanguage==="en"?"en":"id");
      document.documentElement.dataset.theme=nextTheme;
      document.documentElement.lang=savedLanguage==="en"?"en":"id";
    }catch{}
    setReady(true);
  },[]);
  function changeTheme(value:"light"|"dark"){
    setTheme(value);document.documentElement.dataset.theme=value;
    try{localStorage.setItem("natuserp-theme",value);}catch{}
  }
  function changeLanguage(value:"id"|"en"){
    setLanguage(value);document.documentElement.lang=value;
    try{localStorage.setItem("natuserp-language",value);}catch{}
  }
  const en=language==="en";
  const labels=en?{
    general:"General",organizations:"Organizations",help:"Help",nav:"Settings navigation",navHint:"Choose a category to view its settings.",
    account:"ACCOUNT",profile:"Profile",displayName:"Display name",email:"Email address",emailHint:"Changing your email requires a separate verification process.",saveProfile:"Save profile",
    security:"SECURITY",accountSecurity:"Account security",resetHint:"Reset your password using a verified link sent to your account email.",reset:"Send password reset link",sessions:"Sign out all sessions",sessionsHint:"Use this if you lost a device or suspect an unknown login.",signOut:"Sign out everywhere",
    preferences:"PREFERENCES",appearance:"Appearance and language",theme:"Theme",light:"Light",dark:"Dark",language:"Language",saved:"Theme and language are saved on this device.",
    helpCenter:"Help center",helpHint:"Quick answers to common account and workspace questions.",faq1:"How do I change my password?",faq1a:"Open General → Account security → Send password reset link. Check your inbox and spam folder.",
    faq2:"How do I change the theme?",faq2a:"Open General → Appearance and language, then choose Light or Dark.",
    faq3:"How do I manage employee access?",faq3a:"Owners and Admins can open Employees to manage employee records and access according to their permissions.",
    partner:"PARTNER",partnership:"Partnerships",partnerText:"For integration opportunities, product partnerships, and business collaboration. The official submission channel will appear after contact details are verified.",partnerPending:"Partnership channel is being prepared",
    promo:"PROMOTIONS",ads:"Ads & promotions",adsText:"Information about promotional programs, ad placements, and partner offers will be available here.",noCampaign:"No active campaigns",
    community:"COMMUNITY",feedback:"Challenges & feedback",feedbackText:"A space for productivity challenges, feature ideas, and feedback about NatusERP. Connected feedback submission will be added after the official support channel is ready.",communityPending:"Community features are being prepared",
    tabsHint:"Use the arrow keys to move between categories."
  }:{
    general:"Umum",organizations:"Organisasi",help:"Bantuan",nav:"Navigasi pengaturan",navHint:"Pilih kategori untuk melihat pengaturannya.",
    account:"AKUN",profile:"Profil",displayName:"Nama tampilan",email:"Alamat email",emailHint:"Perubahan email membutuhkan proses verifikasi terpisah.",saveProfile:"Simpan profil",
    security:"KEAMANAN",accountSecurity:"Keamanan akun",resetHint:"Atur ulang password melalui tautan verifikasi yang dikirim ke email akun.",reset:"Kirim tautan ubah password",sessions:"Akhiri semua sesi login",sessionsHint:"Gunakan jika perangkat hilang atau ada aktivitas login yang tidak dikenal.",signOut:"Keluar dari semua perangkat",
    preferences:"PREFERENSI",appearance:"Tampilan dan bahasa",theme:"Tema",light:"Terang",dark:"Gelap",language:"Bahasa",saved:"Tema dan bahasa disimpan di perangkat ini.",
    helpCenter:"Pusat bantuan",helpHint:"Panduan singkat untuk pertanyaan umum tentang akun dan workspace.",faq1:"Bagaimana cara mengubah password?",faq1a:"Buka Umum → Keamanan akun → Kirim tautan ubah password. Periksa inbox dan folder spam email.",
    faq2:"Bagaimana cara mengganti tema?",faq2a:"Buka Umum → Tampilan dan bahasa, lalu pilih tema Terang atau Gelap.",
    faq3:"Bagaimana cara mengelola akses karyawan?",faq3a:"Owner atau Admin dapat membuka menu Karyawan untuk mengatur data dan akses sesuai izin organisasi.",
    partner:"MITRA",partnership:"Kerja sama",partnerText:"Untuk peluang integrasi, kemitraan produk, dan kolaborasi bisnis. Kanal pengajuan resmi akan ditampilkan setelah kontak kerja sama diverifikasi.",partnerPending:"Kanal kerja sama sedang disiapkan",
    promo:"PROMOSI",ads:"Iklan & promosi",adsText:"Informasi program promosi, penempatan iklan, dan penawaran mitra akan tersedia di sini.",noCampaign:"Belum ada kampanye aktif",
    community:"KOMUNITAS",feedback:"Tantangan & masukan",feedbackText:"Ruang untuk tantangan produktivitas, ide fitur, dan masukan pengembangan NatusERP. Fitur pengiriman masukan terhubung akan ditambahkan setelah kanal support resmi siap.",communityPending:"Fitur komunitas sedang disiapkan",
    tabsHint:"Gunakan tombol panah untuk berpindah kategori."
  };
  const sectionKeys=["general","organizations","help"] as const;
  function onTabKeyDown(event:React.KeyboardEvent<HTMLButtonElement>,index:number){
    if(event.key!=="ArrowRight"&&event.key!=="ArrowLeft"&&event.key!=="Home"&&event.key!=="End")return;
    event.preventDefault();
    const next=event.key==="Home"?0:event.key==="End"?2:event.key==="ArrowRight"?(index+1)%3:(index+2)%3;
    setSection(sectionKeys[next]);tabs.current[next]?.focus();
  }
  return <div className="settings-layout">
    <aside className="settings-sidebar" aria-label={labels.nav}>
      <span className="settings-sidebar-title">{en?"SETTINGS":"PENGATURAN"}</span>
      <nav className="settings-tabs" role="tablist" aria-label={labels.nav}>
        {sectionKeys.map((key,index)=><button key={key} ref={node=>{tabs.current[index]=node;}} type="button" role="tab" id={`settings-tab-${key}`} aria-controls="settings-panel" aria-selected={section===key} tabIndex={section===key?0:-1} className={section===key?"settings-tab active":"settings-tab"} onClick={()=>setSection(key)} onKeyDown={event=>onTabKeyDown(event,index)}>{key==="general"?"⚙":key==="organizations"?"▣":"?"} {labels[key]}</button>)}
      </nav>
      <p className="settings-sidebar-note">{labels.navHint} {labels.tabsHint}</p>
    </aside>
    <div className="settings-content" id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${section}`} tabIndex={0}>
    {notice&&<p className="notice-success" role="status">{notice}</p>}
    {error&&<p className="notice-error" role="alert">{error}</p>}
    {section==="organizations"?<OrganizationManagement organizations={organizations} english={en} canCreateOrganization={canCreateOrganization} branchAccess={branchAccess}/>:section==="general"?<>
      <section className="panel settings-section">
        <span className="eyebrow">{labels.account}</span><h2>{labels.profile}</h2>
        <form action={updateMemberProfile} className="form settings-form">
          <label>{labels.displayName}<input className="input" name="display_name" defaultValue={initialName} minLength={2} maxLength={80} required/></label>
          <label>{labels.email}<input className="input" value={email} readOnly/><small className="field-hint">{labels.emailHint}</small></label>
          <button className="btn" type="submit">{labels.saveProfile}</button>
        </form>
      </section>
      <section className="panel settings-section">
        <span className="eyebrow">{labels.security}</span><h2>{labels.accountSecurity}</h2>
        <p className="muted">{labels.resetHint}</p>
        <form action={sendMemberPasswordReset}><button className="btn secondary" type="submit">{labels.reset}</button></form>
        <div className="settings-divider"/>
        <strong>{labels.sessions}</strong><p className="muted">{labels.sessionsHint}</p>
        <form action={signOutAllSessions}><button className="btn danger" type="submit">{labels.signOut}</button></form>
      </section>
      <section className="panel settings-section">
        <span className="eyebrow">{labels.preferences}</span><h2>{labels.appearance}</h2>
        <label>{labels.theme}</label><div className="settings-choice-row">
          <button type="button" className={theme==="light"?"btn":"btn secondary"} onClick={()=>changeTheme("light")} disabled={!ready}>{labels.light}</button>
          <button type="button" className={theme==="dark"?"btn":"btn secondary"} onClick={()=>changeTheme("dark")} disabled={!ready}>{labels.dark}</button>
        </div>
        <label>{labels.language}</label><div className="settings-choice-row">
          <button type="button" className={language==="id"?"btn":"btn secondary"} onClick={()=>changeLanguage("id")}>Bahasa Indonesia</button>
          <button type="button" className={language==="en"?"btn":"btn secondary"} onClick={()=>changeLanguage("en")}>English</button>
        </div>
        <p className="field-hint">{labels.saved}</p>
      </section>
    </>:<>
      <section className="panel settings-section" id="pusat-bantuan">
        <span className="eyebrow">{en?"HELP":"BANTUAN"}</span><h2>{labels.helpCenter}</h2><p className="muted">{labels.helpHint}</p>
        <details className="settings-faq"><summary>{labels.faq1}</summary><p>{labels.faq1a}</p></details>
        <details className="settings-faq"><summary>{labels.faq2}</summary><p>{labels.faq2a}</p></details>
        <details className="settings-faq"><summary>{labels.faq3}</summary><p>{labels.faq3a}</p></details>
      </section>
      <section className="panel settings-section" id="kerja-sama"><span className="eyebrow">{labels.partner}</span><h2>{labels.partnership}</h2><p className="muted">{labels.partnerText}</p><span className="member-status pending">{labels.partnerPending}</span></section>
      <section className="panel settings-section" id="iklan-promosi"><span className="eyebrow">{labels.promo}</span><h2>{labels.ads}</h2><p className="muted">{labels.adsText}</p><span className="member-status pending">{labels.noCampaign}</span></section>
      <section className="panel settings-section" id="tantangan-masukan"><span className="eyebrow">{labels.community}</span><h2>{labels.feedback}</h2><p className="muted">{labels.feedbackText}</p><span className="member-status pending">{labels.communityPending}</span></section>
    </>}
    </div>
  </div>;
}
