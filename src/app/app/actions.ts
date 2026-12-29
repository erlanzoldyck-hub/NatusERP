"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createOrganization(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const slug = String(formData.get("slug") || "").trim().toLowerCase();
  if (name.length < 2 || !/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) {
    redirect("/app?error=Nama%20atau%20slug%20organisasi%20tidak%20valid");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await supabase.from("organizations").insert({ name, slug, created_by: user.id, business_mode: "umkm" });
  if (error) redirect("/app?error=" + encodeURIComponent(error.message));
  redirect("/app?notice=Organisasi%20berhasil%20dibuat");
}
