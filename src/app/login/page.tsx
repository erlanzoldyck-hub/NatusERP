import Link from "next/link";
import { signIn, signUp } from "./actions";
import { PasswordField } from "@/components/PasswordField";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="auth-wrap auth-wrap-compact">
    <section className="auth-card auth-card-compact">
      <div className="brand">Natus<span>ERP</span></div>
      <p className="muted auth-tagline">Satu tempat untuk mengelola operasional dan karyawan.</p>
      <h1>Selamat datang</h1>
      <p className="muted auth-intro">Masuk atau buat akun untuk mulai menggunakan NatusERP.</p>
      {params.error && <p role="alert" style={{color:"#b42318",fontSize:13}}>{params.error}</p>}
      {params.notice && <p role="status" style={{color:"#176b4a",fontSize:13}}>{params.notice}</p>}
      <form action={signIn} className="form auth-form">
        <label className="auth-field"><span className="muted">Email</span><input className="input" type="email" name="email" autoComplete="email" required /></label>
        <PasswordField name="password" label="Password" autoComplete="current-password" />
        <div className="auth-forgot"><Link href="/reset-password">Lupa password?</Link></div>
        <button className="btn" type="submit">Masuk</button>
      </form>
      <div className="auth-divider" />
      <form action={signUp} className="form auth-form auth-signup-form">
        <strong style={{fontFamily:"Manrope"}}>Belum punya akun?</strong>
        <label className="auth-field"><span className="muted">Email</span><input className="input" type="email" name="email" placeholder="Email untuk daftar" autoComplete="email" required /></label>
        <PasswordField name="password" placeholder="Password minimal 8 karakter" autoComplete="new-password" />
        <button className="btn secondary" type="submit">Buat akun</button>
      </form>
    </section>
  </main>;
}
