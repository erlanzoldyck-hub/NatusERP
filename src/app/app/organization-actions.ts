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
