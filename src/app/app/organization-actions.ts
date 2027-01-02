"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_ORGANIZATION_COOKIE } from "./organization-context";
function cleanSlug(value: string) { return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, ""); }
export async function updateOrganization(formData: FormData) {
  const organizationId=String(formData.get("organization_id")||"").trim(), name=String(formData.get("name")||"").trim(), slug=cleanSlug(String(formData.get("slug")||""));
  if(!organizationId||name.length<2||name.length>120||!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) return {ok:false as const,error:"Nama atau alamat singkat organisasi tidak valid."};
  const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
  if(!user)return {ok:false as const,error:"Sesi login berakhir. Silakan masuk lagi."};
  const {data:membership,error:membershipError}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
  if(membershipError||!membership||!["owner","admin"].includes(membership.role))return {ok:false as const,error:"Hanya Owner atau Admin aktif organisasi yang dapat mengubah informasi ini."};
  const {data,error}=await supabase.from("organizations").update({name,slug}).eq("id",organizationId).select("id,name,slug").maybeSingle();
  if(error)return {ok:false as const,error:error.code==="23505"?"Alamat singkat sudah digunakan organisasi lain.":"Organisasi gagal diperbarui. Periksa izin dan coba lagi."};
  if(!data)return {ok:false as const,error:"Organisasi tidak ditemukan atau tidak dapat diubah."};
  revalidatePath("/app"); revalidatePath("/app/pengaturan"); revalidatePath("/app/karyawan"); return {ok:true as const};
}
export async function selectOrganization(formData: FormData) {
  const organizationId=String(formData.get("organization_id")||"").trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) redirect("/app?error=Organisasi%20tidak%20valid");
  const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser();
  if(!user||user.app_metadata?.account_type==="employee")redirect("/login");
  const {data:membership,error}=await supabase.from("organization_members").select("organization_id").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
  if(error||!membership)redirect("/app?error=Akses%20organisasi%20tidak%20dapat%20diverifikasi");
  const store=await cookies(); store.set(ACTIVE_ORGANIZATION_COOKIE,organizationId,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/app",maxAge:60*60*24*180});
  for(const path of ["/app","/app/penjualan","/app/stok","/app/karyawan","/app/absensi","/app/payroll"])revalidatePath(path);
  redirect("/app");
}


const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function getBranchManagerMembership(supabase:any,organizationId:string,userId:string) {
  const {data:membership,error}=await supabase.from("organization_members")
    .select("role,status").eq("organization_id",organizationId).eq("user_id",userId).eq("status","active").maybeSingle();
  if(error||!membership||!["owner","admin","hr"].includes(membership.role))return null;
  return membership;
}

export async function createBranch(formData:FormData) {
  const organizationId=String(formData.get("organization_id")||"").trim();
  const name=String(formData.get("name")||"").trim();
  const address=String(formData.get("address")||"").trim();
  if(!uuidPattern.test(organizationId)||name.length<2||name.length>120||address.length>240)
    return {ok:false as const,error:"Nama atau alamat cabang tidak valid."};
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user||user.app_metadata?.account_type==="employee")return {ok:false as const,error:"Sesi member tidak valid."};
  const {data:membership,error:membershipError}=await supabase.from("organization_members")
    .select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
  if(membershipError||!membership||!["owner","admin"].includes(membership.role))
    return {ok:false as const,error:"Hanya Owner atau Admin yang dapat membuat cabang."};
  const {data,error}=await supabase.from("branches")
    .insert({organization_id:organizationId,name,address:address||null,is_active:true})
    .select("id").maybeSingle();
  if(error||!data)return {ok:false as const,error:error?.code==="23505"?"Nama cabang sudah digunakan.":"Cabang gagal dibuat. Periksa izin dan coba lagi."};
  revalidatePath("/app");revalidatePath("/app/pengaturan");revalidatePath("/app/karyawan");revalidatePath("/app/stok");
  return {ok:true as const};
}

export async function assignMemberToBranch(formData:FormData) {
  const organizationId=String(formData.get("organization_id")||"").trim();
  const memberId=String(formData.get("user_id")||"").trim();
  const branchId=String(formData.get("branch_id")||"").trim();
  if(!uuidPattern.test(organizationId)||!uuidPattern.test(memberId)||!uuidPattern.test(branchId))
    return {ok:false as const,error:"Data penugasan cabang tidak valid."};
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user||user.app_metadata?.account_type==="employee")return {ok:false as const,error:"Sesi member tidak valid."};
  const membership=await getBranchManagerMembership(supabase,organizationId,user.id);
  if(!membership)return {ok:false as const,error:"Tidak memiliki izin mengelola penugasan cabang."};
  const [{data:target,error:targetError},{data:branch,error:branchError},{data:employee,error:employeeError}]=await Promise.all([
    supabase.from("organization_members").select("role,status").eq("organization_id",organizationId).eq("user_id",memberId).eq("status","active").maybeSingle(),
    supabase.from("branches").select("id").eq("organization_id",organizationId).eq("id",branchId).eq("is_active",true).maybeSingle(),
    supabase.from("employees").select("id").eq("organization_id",organizationId).eq("auth_user_id",memberId).maybeSingle()
  ]);
  if(targetError||branchError||employeeError)return {ok:false as const,error:"Data anggota atau cabang gagal diverifikasi."};
  if(!target||!["manager","staff"].includes(target.role))return {ok:false as const,error:"Penugasan hanya berlaku untuk akun Manager atau Staff aktif."};
  if(employee)return {ok:false as const,error:"Akun Employee hanya boleh memakai Portal Karyawan."};
  if(!branch)return {ok:false as const,error:"Cabang tidak aktif atau bukan milik organisasi ini."};
  const {error}=await supabase.from("branch_member_assignments").insert({organization_id:organizationId,user_id:memberId,branch_id:branchId,created_by:user.id});
  if(error)return {ok:false as const,error:error.code==="23505"?"Anggota sudah ditugaskan ke cabang ini.":"Penugasan cabang gagal disimpan."};
  revalidatePath("/app");revalidatePath("/app/pengaturan");revalidatePath("/app/penjualan");revalidatePath("/app/stok");
  return {ok:true as const};
}

export async function removeMemberFromBranch(formData:FormData) {
  const organizationId=String(formData.get("organization_id")||"").trim();
  const memberId=String(formData.get("user_id")||"").trim();
  const branchId=String(formData.get("branch_id")||"").trim();
  if(!uuidPattern.test(organizationId)||!uuidPattern.test(memberId)||!uuidPattern.test(branchId))
    return {ok:false as const,error:"Data penugasan cabang tidak valid."};
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user||user.app_metadata?.account_type==="employee")return {ok:false as const,error:"Sesi member tidak valid."};
  if(!await getBranchManagerMembership(supabase,organizationId,user.id))
    return {ok:false as const,error:"Tidak memiliki izin mengelola penugasan cabang."};
  const {data:target,error:targetError}=await supabase.from("organization_members")
    .select("role,status").eq("organization_id",organizationId).eq("user_id",memberId).eq("status","active").maybeSingle();
  if(targetError||!target||!["manager","staff"].includes(target.role))
    return {ok:false as const,error:"Akun Manager atau Staff aktif tidak ditemukan."};
  const {error}=await supabase.from("branch_member_assignments")
    .delete().eq("organization_id",organizationId).eq("user_id",memberId).eq("branch_id",branchId);
  if(error)return {ok:false as const,error:"Penugasan cabang gagal dihapus."};
  revalidatePath("/app");revalidatePath("/app/pengaturan");revalidatePath("/app/penjualan");revalidatePath("/app/stok");
  return {ok:true as const};
}
