"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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
}

export async function setBusinessMode(formData: FormData) {
  const organizationId = String(formData.get("organizationId") || "");
  const mode = String(formData.get("mode") || "");
  if (!organizationId || !["umkm", "enterprise"].includes(mode)) {
    redirect("/app?error=Pilihan%20mode%20tidak%20valid");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase.from("organization_members")
    .select("role").eq("organization_id", organizationId)
    .eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    redirect("/app?error=Hanya%20owner%20atau%20admin%20yang%20dapat%20mengubah%20mode");
  }
  const { error } = await supabase.from("organizations")
    .update({ business_mode: mode }).eq("id", organizationId);
  if (error) redirect("/app?error=" + encodeURIComponent(error.message));
  revalidatePath("/app");
  redirect("/app?notice=Mode%20tampilan%20berhasil%20diubah");
}
