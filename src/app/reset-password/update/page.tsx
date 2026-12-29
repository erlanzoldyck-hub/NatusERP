import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updatePassword } from "../actions";
import { PasswordField } from "@/components/PasswordField";

type Props = { searchParams: Promise<{ error?: string }> };

export default async function UpdatePasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/reset-password?error=Sesi%20pemulihan%20tidak%20valid%2C%20minta%20tautan%20baru");
  return <main className="auth-wrap"><section className="auth-card">
    <div className="brand">Natus<span>ERP</span></div>
    <h1 style={{marginTop:24}}>Buat password baru</h1>
    <p className="muted" style={{marginBottom:20}}>Gunakan minimal 12 karakter untuk password baru.</p>
    {params.error && <p role="alert" style={{color:"#b42318",fontSize:13}}>{params.error}</p>}
    <form action={updatePassword} className="form">
      <PasswordField name="password" label="Password baru" autoComplete="new-password" minLength={12} />
      <PasswordField name="confirmation" label="Ulangi password baru" autoComplete="new-password" minLength={12} />
      <button className="btn" type="submit">Simpan password baru</button>
    </form>
    <p className="muted" style={{marginTop:20}}><Link href="/login">Kembali ke login</Link></p>
  </section></main>;
}
