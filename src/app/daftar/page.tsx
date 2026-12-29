import Link from "next/link";
import { signUp } from "./actions";
import { PasswordField } from "@/components/PasswordField";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

export default async function RegisterPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="auth-wrap auth-wrap-compact">
    <section className="auth-card auth-card-compact">
      <Link href="/" className="brand">Natus<span>ERP</span></Link>
      <p className="muted auth-tagline">Mulai rapikan operasional usahamu.</p>
      <h1>Buat akun baru</h1>
      <p className="muted auth-intro">Daftar untuk mulai menggunakan NatusERP.</p>
      {params.error && <p role="alert" style={{color:"#b42318",fontSize:13}}>{params.error}</p>}
      {params.notice && <p role="status" style={{color:"#176b4a",fontSize:13}}>{params.notice}</p>}
      <form action={signUp} className="form auth-form">
        <label className="auth-field"><span className="muted">Email</span><input className="input" type="email" name="email" placeholder="Email aktif kamu" autoComplete="email" required /></label>
        <PasswordField name="password" label="Password" placeholder="Minimal 12 karakter" autoComplete="new-password" minLength={12} />
        <button className="btn" type="submit">Buat akun</button>
      </form>
      <div className="auth-register-prompt"><span>Sudah punya akun?</span><Link href="/login">Masuk</Link></div>
      <Link href="/" className="auth-back-home">← Kembali ke halaman utama</Link>
    </section>
  </main>;
}
