"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function getAppOrigin() {
  const configured = process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "");
  return configured.replace(/\/$/, "");
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  if (!email) redirect("/reset-password?error=Masukkan%20email%20akun");
  const appOrigin = getAppOrigin();
  if (!appOrigin) redirect("/reset-password?error=URL%20aplikasi%20belum%20dikonfigurasi");
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: appOrigin + "/auth/callback?next=%2Freset-password%2Fupdate"
  });
  if (error) redirect("/reset-password?error=" + encodeURIComponent(error.message));
  redirect("/reset-password?notice=Jika%20email%20terdaftar%2C%20tautan%20pemulihan%20akan%20dikirim");
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") || "");
  const confirmation = String(formData.get("confirmation") || "");
  if (password.length < 8 || password !== confirmation) {
    redirect("/reset-password/update?error=Password%20minimal%208%20karakter%20dan%20harus%20sama");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/reset-password?error=Sesi%20pemulihan%20tidak%20valid%2C%20minta%20tautan%20baru");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/reset-password/update?error=" + encodeURIComponent(error.message));
  redirect("/login?notice=Password%20berhasil%20diperbarui%2C%20silakan%20login");
}
