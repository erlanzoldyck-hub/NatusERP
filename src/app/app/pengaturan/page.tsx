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
  const {data: memberships,error: membershipsError}=await supabase.from("organization_members")
    .select("role,status,organizations(id,name,slug)")
    .eq("user_id",user.id).eq("status","active");
  const organizations=(memberships||[]).map((m:any)=>({
    id:m.organizations?.id,name:m.organizations?.name,slug:m.organizations?.slug,role:m.role
  })).filter((org:any)=>org.id&&org.name&&org.slug);
  const canCreateOrganization=organizations.length===0||organizations.some((org:any)=>["owner","admin"].includes(org.role));
  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">Pengaturan akun member</div></div>
      <Link className="btn secondary" href="/app">← Kembali ke workspace</Link>
    </header>
    <section className="sales-page-heading">
      <span className="eyebrow">AKUN & PREFERENSI</span>
      <h1>Pengaturan</h1>
      <p className="muted">Atur profil, keamanan, tampilan, organisasi, dan bantuan akunmu.</p>
    </section>
    {membershipsError&&<p className="notice-error" role="alert">Daftar organisasi belum dapat dimuat. Coba muat ulang halaman.</p>}
    <SettingsWorkspace email={user.email||""} initialName={initialName} notice={params.notice} error={params.error} organizations={organizations} canCreateOrganization={canCreateOrganization}/>
  </main>;
}
