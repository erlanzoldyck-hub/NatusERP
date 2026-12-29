import Link from "next/link";
import { requestPasswordReset } from "./actions";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="auth-wrap"><section className="auth-card">
    <div className="brand">Natus<span>ERP</span></div>
    <h1 style={{marginTop:24}}>Lupa password?</h1>
    <p className="muted" style={{marginBottom:20}}>Masukkan email akun. Kami akan mengirim tautan untuk membuat password baru.</p>
    {params.error && <p role="alert" style={{color:"#b42318",fontSize:13}}>{params.error}</p>}
    {params.notice && <p role="status" style={{color:"#176b4a",fontSize:13}}>{params.notice}</p>}
    <form action={requestPasswordReset} className="form">
      <label className="muted">Email akun</label>
      <input className="input" type="email" name="email" autoComplete="email" required />
      <button className="btn" type="submit">Kirim tautan pemulihan</button>
    </form>
    <p className="muted" style={{marginTop:20}}><Link href="/login">Kembali ke login</Link></p>
  </section></main>;
}
