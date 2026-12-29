import { signIn, signUp } from "./actions";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  return <main className="auth-wrap">
    <section className="auth-card">
      <div className="brand">Natus<span>ERP</span></div>
      <p className="muted" style={{margin:"8px 0 24px"}}>Satu tempat untuk mengelola operasional dan karyawan.</p>
      <h1>Selamat datang</h1>
      <p className="muted" style={{marginBottom:20}}>Masuk atau buat akun untuk mulai menggunakan NatusERP.</p>
      {params.error && <p role="alert" style={{color:"#b42318",fontSize:13}}>{params.error}</p>}
      {params.notice && <p role="status" style={{color:"#176b4a",fontSize:13}}>{params.notice}</p>}
      <form action={signIn} className="form">
        <label className="muted">Email</label><input className="input" type="email" name="email" autoComplete="email" required />
        <label className="muted">Password</label><input className="input" type="password" name="password" autoComplete="current-password" required minLength={8} />
        <button className="btn" type="submit">Masuk</button>
      </form>
      <div style={{height:1,background:"var(--line)",margin:"22px 0"}} />
      <form action={signUp} className="form">
        <strong style={{fontFamily:"Manrope"}}>Belum punya akun?</strong>
        <input className="input" type="email" name="email" placeholder="Email untuk daftar" required />
        <input className="input" type="password" name="password" placeholder="Password minimal 8 karakter" minLength={8} required />
        <button className="btn secondary" type="submit">Buat akun</button>
      </form>
    </section>
  </main>;
}
