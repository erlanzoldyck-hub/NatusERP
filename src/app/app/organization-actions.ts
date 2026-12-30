"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function cleanSlug(value: string) {
  return value.normalize("NFKD").replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "");
}

export async function updateOrganization(formData: FormData) {
  const organizationId = String(formData.get("organization_id") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const slug = cleanSlug(String(formData.get("slug") || ""));
  if (!organizationId || name.length < 2 || name.length > 120 ||
      !/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) {
    return { ok: false as const, error: "Nama atau alamat singkat organisasi tidak valid." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir. Silakan masuk lagi." };

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members").select("role")
    .eq("organization_id", organizationId).eq("user_id", user.id)
    .eq("status", "active").maybeSingle();
  if (membershipError || !membership || !["owner", "admin"].includes(membership.role)) {
    return { ok: false as const, error: "Hanya Owner atau Admin aktif organisasi yang dapat mengubah informasi ini." };
  }

  const { data, error } = await supabase.from("organizations")
    .update({ name, slug }).eq("id", organizationId)
    .select("id,name,slug").maybeSingle();
  if (error) return { ok: false as const, error: error.code === "23505" ? "Alamat singkat sudah digunakan organisasi lain." : "Organisasi gagal diperbarui. Periksa izin dan coba lagi." };
  if (!data) return { ok: false as const, error: "Organisasi tidak ditemukan atau tidak dapat diubah." };

  revalidatePath("/app");
  revalidatePath("/app/pengaturan");
  revalidatePath("/app/karyawan");
  return { ok: true as const };
}
