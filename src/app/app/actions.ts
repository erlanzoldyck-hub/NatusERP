"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CreateOrganizationState = {
  error?: string;
  name?: string;
  slug?: string;
  success?: boolean;
};

function sanitizeSlug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createOrganization(_previous: CreateOrganizationState, formData: FormData): Promise<CreateOrganizationState> {
  const name = String(formData.get("name") || "").trim();
  const slug = sanitizeSlug(String(formData.get("slug") || ""));
  if (name.length < 2 || name.length > 120) {
    return { error: "Nama usaha harus terdiri dari 2–120 karakter.", name, slug };
  }
  if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) {
    return { error: "Slug minimal 3 karakter. Coba nama singkat seperti natus-coil.", name, slug };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sesi login berakhir. Silakan masuk lagi.", name, slug };

  const { error } = await supabase.from("organizations").insert({
    name, slug, created_by: user.id, business_mode: "umkm"
  });
  if (error) {
    if (error.code === "23505") return { error: "Slug ini sudah dipakai. Coba tambahkan nama kota atau angka.", name, slug };
    return { error: "Organisasi belum berhasil dibuat: " + error.message, name, slug };
  }
  revalidatePath("/app");
  return { success: true, name, slug };
}

const tourMenus = ["home", "sales", "stock", "employees"] as const;
type TourMenu = (typeof tourMenus)[number];
type TourStatus = "in_progress" | "skipped" | "completed";

export async function saveTourProgress(menuKey: TourMenu, status: TourStatus, currentStep: number) {
  if (!tourMenus.includes(menuKey) || !["in_progress", "skipped", "completed"].includes(status)) {
    throw new Error("Status panduan tidak valid.");
  }
  if (!Number.isInteger(currentStep) || currentStep < 0 || currentStep > 10) {
    throw new Error("Langkah panduan tidak valid.");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sesi login berakhir. Silakan masuk lagi.");

  const { error } = await supabase.from("onboarding_progress").upsert({
    user_id: user.id,
    menu_key: menuKey,
    status,
    current_step: currentStep,
    completed_at: status === "completed" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id,menu_key" });
  if (error) throw new Error("Progress panduan gagal disimpan: " + error.message);
  revalidatePath("/app");
  return { ok: true, status, currentStep };
}

export async function setBusinessMode(organizationId: string, requestedMode: "umkm" | "enterprise") {
  if (!organizationId || !["umkm", "enterprise"].includes(requestedMode)) {
    return { ok: false as const, error: "Pilihan mode tidak valid." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir. Silakan masuk lagi." };

  const { data: membership, error: memberError } = await supabase.from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (memberError || !membership || !["owner", "admin"].includes(membership.role)) {
    return { ok: false as const, error: "Akun ini tidak memiliki izin mengubah mode organisasi." };
  }

  const { data: updated, error: updateError } = await supabase.from("organizations")
    .update({ business_mode: requestedMode })
    .eq("id", organizationId)
    .select("id,business_mode")
    .maybeSingle();

  if (updateError) return { ok: false as const, error: "Mode gagal disimpan: " + updateError.message };
  if (!updated || updated.business_mode !== requestedMode) {
    return { ok: false as const, error: "Mode belum tersimpan. Periksa izin organisasi lalu coba lagi." };
  }

  revalidatePath("/app");
  return { ok: true as const, mode: updated.business_mode as "umkm" | "enterprise" };
}
