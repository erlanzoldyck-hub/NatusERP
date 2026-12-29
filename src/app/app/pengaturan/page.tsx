import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SettingsWorkspace } from "./SettingsWorkspace";

type Props={searchParams:Promise<{notice?:string;error?:string}>};

export default async function SettingsPage({searchParams}:Props){
  const params=await searchParams;
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)redirect("/login");
  if(user.app_metadata?.account_type==="employee")redirect("/app/me");
  const metadata=user.user_metadata||{};
  const initialName=String(metadata.display_name||metadata.full_name||metadata.name||user.email?.split("@")[0]||"Member");
  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">Pengaturan akun member</div></div>
      <Link className="btn secondary" href="/app">← Kembali ke workspace</Link>
    </header>
    <section className="sales-page-heading">
      <span className="eyebrow">AKUN & PREFERENSI</span>
      <h1>Pengaturan</h1>
      <p className="muted">Atur profil, keamanan, tampilan, dan bantuan akunmu.</p>
    </section>
    <SettingsWorkspace email={user.email||""} initialName={initialName} notice={params.notice} error={params.error}/>
  </main>;
}
