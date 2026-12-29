import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { saveDonationDestination, setDonationDestinationStatus } from "../actions";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

export default async function MasterAdminPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: allowed, error: accessError } = await supabase.rpc("is_current_user_master_admin");
  if (accessError || allowed !== true) redirect("/app?error=Akses%20Master%20Admin%20ditolak");

  const [{ data: summaryRows, error: summaryError }, { data: destinations, error: destinationsError }] = await Promise.all([
    supabase.rpc("master_admin_dashboard_summary"),
    supabase.from("donation_destinations").select("id,provider,account_label,account_number,account_holder,note,is_active,created_at").order("sort_order").order("created_at", { ascending: false })
  ]);
  const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows;
  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">RakitLabs · Master Admin</div></div>
      <Link className="btn secondary" href="/app">Kembali ke workspace</Link>
    </header>
    <section className="hero"><p className="hero-kicker">RAKITLABS · CONTROL CENTER</p><h1>Master Admin</h1><p>Pemantauan penggunaan NatusERP dan pengaturan tujuan dukungan aplikasi.</p></section>
    {params.error && <p className="notice-error" role="alert">{params.error}</p>}
    {params.notice && <p className="notice-success" role="status">{params.notice}</p>}
    <section className="dashboard-section">
      <div className="section-heading"><div><span className="eyebrow">ANALITIK PLATFORM</span><h2>Ringkasan pengguna</h2></div></div>
      {summaryError ? <div className="panel"><p className="notice-error">Ringkasan belum dapat dimuat. Periksa RPC dan izin database.</p></div> : <div className="grid">
        <article className="tile"><small>Total pengguna terdaftar</small><strong>{summary?.total_users ?? 0}</strong><p>Seluruh akun Auth NatusERP</p></article>
        <article className="tile"><small>Total organisasi</small><strong>{summary?.total_organizations ?? 0}</strong><p>Workspace yang sudah dibuat</p></article>
        <article className="tile"><small>Membership aktif</small><strong>{summary?.active_memberships ?? 0}</strong><p>Keanggotaan organisasi aktif</p></article>
        <article className="tile"><small>Pengguna baru · 30 hari</small><strong>{summary?.new_users_30d ?? 0}</strong><p>Akun terdaftar dalam 30 hari terakhir</p></article>
      </div>}
    </section>
    <section className="dashboard-section">
      <div className="section-heading"><div><span className="eyebrow">PENGATURAN MASTER</span><h2>Tujuan donasi / dukungan</h2></div></div>
      <div className="panel">
        <p className="muted">Hanya Master Admin yang dapat menambah dan mengaktifkan tujuan pembayaran. Nomor rekening dan e-wallet tidak ditampilkan sebagai data publik di halaman ini.</p>
        <form action={saveDonationDestination} className="form" style={{maxWidth:"none"}}>
          <label className="muted">Jenis tujuan<select className="input" name="provider" required defaultValue="DANA"><option>DANA</option><option>OVO</option><option>GoPay</option><option>ShopeePay</option><option>Bank</option></select></label>
          <label className="muted">Label rekening / e-wallet<input className="input" name="account_label" required maxLength={80} placeholder="Contoh: DANA RakitLabs" /></label>
          <label className="muted">Nomor rekening / e-wallet<input className="input" name="account_number" required maxLength={80} placeholder="Masukkan nomor tujuan" /></label>
          <label className="muted">Nama pemilik<input className="input" name="account_holder" required maxLength={120} placeholder="Nama pemilik akun" /></label>
          <label className="muted">Catatan (opsional)<input className="input" name="note" maxLength={240} placeholder="Contoh: Dukungan pengembangan NatusERP" /></label>
          <button className="btn" type="submit">Simpan tujuan donasi</button>
        </form>
      </div>
      <div className="panel">
        <h2 style={{fontFamily:"Manrope, sans-serif",fontSize:17,marginTop:0}}>Daftar tujuan pembayaran</h2>
        {destinationsError ? <p className="notice-error">Data tujuan belum dapat dimuat.</p> : !destinations?.length ? <p className="muted">Belum ada tujuan pembayaran yang ditambahkan.</p> : <div style={{display:"grid",gap:12}}>{destinations.map((item:any)=><article key={item.id} style={{border:"1px solid var(--line)",borderRadius:13,padding:13,display:"grid",gap:6}}>
          <div style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center"}}><strong>{item.account_label}</strong><span className="eyebrow">{item.is_active ? "AKTIF" : "NONAKTIF"}</span></div>
          <div className="muted">{item.provider} · {item.account_number}</div><div className="muted">Atas nama: {item.account_holder}</div>{item.note && <div className="muted">{item.note}</div>}
          <form action={setDonationDestinationStatus}><input type="hidden" name="id" value={item.id}/><input type="hidden" name="active" value={String(!item.is_active)}/><button className="btn secondary" type="submit">{item.is_active ? "Nonaktifkan" : "Aktifkan"}</button></form>
        </article>)}</div>}
      </div>
    </section>
    <p className="muted" style={{marginTop:20}}>Login: {user.email} · Data agregat platform, akses dibatasi untuk akun Master Admin terverifikasi.</p>
  </main>;
}
