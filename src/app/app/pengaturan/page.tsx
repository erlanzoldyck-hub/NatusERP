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
  const branchAccess=await Promise.all(organizations.map(async (org:any)=>{
    if(!["owner","admin","hr"].includes(org.role))return {organizationId:org.id,branches:[],members:[],assignments:[]};
    const [branchResult,memberResult,assignmentResult,employeeResult]=await Promise.all([
      supabase.from("branches").select("id,name,address,is_active").eq("organization_id",org.id).order("name"),
      supabase.from("organization_members").select("user_id,role,status").eq("organization_id",org.id).eq("status","active").in("role",["manager","staff"]),
      supabase.from("branch_member_assignments").select("user_id,branch_id").eq("organization_id",org.id),
      supabase.from("employees").select("auth_user_id").eq("organization_id",org.id).not("auth_user_id","is",null)
    ]);
    const employeeUserIds=new Set((employeeResult.data||[]).map((row:any)=>row.auth_user_id).filter(Boolean));
    const candidateMembers=(memberResult.data||[]).filter((row:any)=>!employeeUserIds.has(row.user_id));
    const memberIds=candidateMembers.map((row:any)=>row.user_id);
    const profileResult=memberIds.length?await supabase.from("profiles").select("id,full_name").in("id",memberIds):{data:[]};
    const profileNames=new Map((profileResult.data||[]).map((row:any)=>[row.id,row.full_name]));
    return {
      organizationId:org.id,
      branches:(branchResult.data||[]).map((row:any)=>({id:row.id,name:row.name,address:row.address,is_active:row.is_active})),
      members:candidateMembers.map((row:any)=>({userId:row.user_id,role:row.role,fullName:String(profileNames.get(row.user_id)||("Anggota "+row.user_id.slice(0,8)))})),
      assignments:(assignmentResult.data||[]).map((row:any)=>({userId:row.user_id,branchId:row.branch_id}))
    };
  }));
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
    <SettingsWorkspace email={user.email||""} initialName={initialName} notice={params.notice} error={params.error} organizations={organizations} canCreateOrganization={canCreateOrganization} branchAccess={branchAccess}/>
  </main>;
}
