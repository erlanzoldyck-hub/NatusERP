"use server";

import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const identifier = String(formData.get("identifier") || "").trim();
  const organizationSlug = String(formData.get("organization_slug") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!identifier || !password) {
    redirect("/login?error=Lengkapi%20email%20atau%20ID%20karyawan%20dan%20password");
  }

  let email = identifier.toLowerCase();
  if (!identifier.includes("@")) {
    const employeeCode = identifier.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._-]{0,59}$/.test(employeeCode) ||
        !/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(organizationSlug)) {
      redirect("/login?error=Masukkan%20ID%20karyawan%20dan%20kode%20organisasi%20yang%20valid");
    }
    const digest = createHash("sha256")
      .update(organizationSlug + ":" + employeeCode, "utf8")
      .digest("hex");
    email = "emp-" + digest + "@employees.natuserp.invalid";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect("/login?error=Format%20email%20tidak%20valid");
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=ID%20atau%20password%20tidak%20cocok");
  redirect("/app");
}
