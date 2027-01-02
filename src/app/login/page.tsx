import Link from "next/link";
import { signIn } from "./actions";
import { PasswordField } from "@/components/PasswordField";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="auth-wrap auth-wrap-compact">
    <section className="auth-card auth-card-compact">
      <Link href="/" className="brand">Natus<span>ERP</span></Link>
      <p className="muted auth-tagline">Satu tempat untuk mengelola operasional dan karyawan.</p>
      <h1>Selamat datang kembali</h1>
      <p className="muted auth-intro">Masuk untuk melanjutkan aktivitas usahamu.</p>
      {params.error && <p role="alert" style={{color:"#b42318",fontSize:13}}>{params.error}</p>}
      {params.notice && <p role="status" style={{color:"#176b4a",fontSize:13}}>{params.notice}</p>}
      <form action={signIn} className="form auth-form">
        <label className="auth-field"><span className="muted">Email atau ID Karyawan</span><input className="input" type="text" name="identifier" autoComplete="username" maxLength={254} required placeholder="Email atau kode karyawan" /></label>
        <label className="auth-field"><span className="muted">Kode organisasi (khusus login ID Karyawan)</span><input className="input" type="text" name="organization_slug" autoComplete="organization" maxLength={60} placeholder="Contoh: natus-coil" /></label>
        <PasswordField name="password" label="Password" autoComplete="current-password" />
        <p className="muted" style={{fontSize:12,marginTop:-6}}>Login email tetap seperti biasa. Karyawan dapat masuk memakai ID Karyawan dan kode organisasi yang diberikan Owner.</p>
        <div className="auth-forgot"><Link href="/reset-password">Lupa password?</Link></div>
        <p className="muted" style={{fontSize:12}}>Jika masuk menggunakan ID Karyawan, hubungi Owner/Admin untuk reset password.</p>
        <button className="btn" type="submit">Masuk</button>
      </form>
      <div className="auth-register-prompt"><span>Belum punya akun?</span><Link href="/daftar">Buat akun sekarang</Link></div>
      <Link href="/" className="auth-back-home">← Kembali ke halaman utama</Link>
    </section>
  </main>;
}
