"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  if (!email || !password) redirect("/login?error=Lengkapi%20email%20dan%20password");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=" + encodeURIComponent(error.message));
  redirect("/app");
}

export async function signUp(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  if (!email || password.length < 8) redirect("/login?error=Gunakan%20email%20valid%20dan%20password%20minimal%208%20karakter");
  const supabase = await createClient();
  const appOrigin = process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : undefined);
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { emailRedirectTo: appOrigin ? appOrigin + "/auth/callback" : undefined }
  });
  if (error) redirect("/login?error=" + encodeURIComponent(error.message));
  if (data.session) redirect("/app");
  redirect("/login?notice=Periksa%20email%20untuk%20konfirmasi%20akun");
}
