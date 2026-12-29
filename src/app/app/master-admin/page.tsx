import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { saveDonationDestination, setDonationDestinationStatus } from "../actions";

type Props = { searchParams: Promise<{ error?: string; notice?: string; page?: string }> };
const statusLabels: Record<string, string> = {
  active: "Aktif",
  invited: "Diundang",
  suspended: "Ditangguhkan",
  no_org: "Belum punya organisasi"
};

type DashboardUser = {
  user_id: string;
  full_name: string;
  email: string;
  organization_name: string | null;
  member_role: string | null;
  membership_status: string;
  joined_at: string;
};

export default async function MasterAdminPage({ searchParams }: Props) {
  const params = await searchParams;
  const pageNumber = Math.max(1, Math.min(100000, Number.parseInt(params.page || "1", 10) || 1));
  const pageSize = 10;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: allowed, error: accessError } = await supabase.rpc("is_current_user_master_admin");
  if (accessError || allowed !== true) redirect("/app?error=Akses%20Master%20Admin%20ditolak");

  const [
    { data: summaryRows, error: summaryError },
    { data: destinations, error: destinationsError },
    { data: memberRows, error: membersError },
    { data: memberCount, error: memberCountError }
  ] = await Promise.all([
    supabase.rpc("master_admin_dashboard_summary"),
    supabase.from("donation_destinations").select("id,provider,account_label,account_number,account_holder,note,is_active,created_at").order("sort_order").order("created_at", { ascending: false }),
    supabase.rpc("master_admin_dashboard_users", { p_search: null, p_status: "all", p_limit: pageSize, p_offset: (pageNumber - 1) * pageSize }),
    supabase.rpc("master_admin_dashboard_user_count")
  ]);
  const summary = Array.isArray(summaryRows) ? summaryRows[0] : summaryRows;
  const members = (Array.isArray(memberRows) ? memberRows : []) as DashboardUser[];
  const totalPages = Math.max(1, Math.ceil(Number(memberCount || 0) / pageSize));
  const pageWindowStart = Math.max(1, Math.min(pageNumber - 3, totalPages - 6));
  const pageWindowEnd = Math.min(totalPages, pageWindowStart + 6);

  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">RakitLabs · Master Admin</div></div>
      <Link className="btn secondary" href="/app">Kembali ke workspace</Link>
    </header>
    <section className="hero"><p className="hero-kicker">RAKITLABS · CONTROL CENTER</p><h1>Master Admin</h1><p>Pemantauan penggunaan NatusERP, daftar member, integrasi toko, dan pengaturan dukungan aplikasi.</p></section>
    {params.error && <p className="notice-error" role="alert">{params.error}</p>}
    {params.notice && <p className="notice-success" role="status">{params.notice}</p>}

    <section className="dashboard-section" id="platform-summary">
      <div className="section-heading"><div><span className="eyebrow">ANALITIK PLATFORM</span><h2>Ringkasan pengguna</h2></div></div>
      {summaryError ? <div className="panel"><p className="notice-error" role="alert">Ringkasan belum dapat dimuat. Periksa RPC dan izin database.</p></div> : <div className="grid">
        <article className="tile"><small>Total pengguna terdaftar</small><strong>{summary?.total_users ?? 0}</strong><p>Seluruh akun Auth NatusERP</p></article>
        <article className="tile"><small>Total organisasi</small><strong>{summary?.total_organizations ?? 0}</strong><p>Workspace yang sudah dibuat</p></article>
        <article className="tile"><small>Membership aktif</small><strong>{summary?.active_memberships ?? 0}</strong><p>Keanggotaan organisasi aktif</p></article>
        <article className="tile"><small>Pengguna baru · 30 hari</small><strong>{summary?.new_users_30d ?? 0}</strong><p>Akun terdaftar dalam 30 hari terakhir</p></article>
      </div>}
    </section>

    <section className="dashboard-section" id="member-directory">
      <div className="section-heading"><div><span className="eyebrow">DIREKTORI PLATFORM</span><h2>Daftar member</h2></div></div>
      <div className="panel member-directory-panel">
        {membersError || memberCountError ? <p className="notice-error" role="alert">Direktori belum tersedia. Pastikan migration direktori sudah diterapkan dan RPC dapat diakses.</p> : members.length === 0 ? <p className="muted member-empty">Belum ada data member.</p> : <>
          <div className="member-scroll-hint" aria-hidden="true"><span>Geser tabel ke samping untuk melihat kolom lainnya</span><span className="member-scroll-arrows">← →</span></div>
          <div className="member-table-wrap" tabIndex={0} role="region" aria-label="Tabel daftar member, dapat digeser ke samping">
            <table className="member-table">
              <thead><tr><th>Nama member</th><th>Member UUID</th><th>Email</th><th>Organisasi</th><th>Peran</th><th>Status</th><th>Bergabung</th></tr></thead>
              <tbody>{members.map((item, index) => <tr key={item.user_id + ":" + (item.organization_name || "none") + ":" + index}>
                <td data-label="Nama member"><strong>{item.full_name || "Nama belum diisi"}</strong></td>
                <td data-label="Member UUID"><span className="member-uuid">{item.user_id}</span></td>
                <td data-label="Email">{item.email || "—"}</td>
                <td data-label="Organisasi">{item.organization_name || "Belum ada organisasi"}</td>
                <td data-label="Peran">{item.member_role || "—"}</td>
                <td data-label="Status"><span className={"member-status " + item.membership_status}>{statusLabels[item.membership_status] || item.membership_status}</span></td>
                <td data-label="Bergabung">{new Date(item.joined_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="member-pagination" aria-label="Halaman daftar member">
            {pageNumber > 1 && <Link className="member-page-link" href={`/app/master-admin?page=${pageNumber - 1}#member-directory`} aria-label="Halaman sebelumnya">‹</Link>}
            {pageWindowStart > 1 && <><Link className="member-page-link" href="/app/master-admin?page=1#member-directory">1</Link><span className="member-page-ellipsis">…</span></>}
            {Array.from({ length: pageWindowEnd - pageWindowStart + 1 }, (_, index) => pageWindowStart + index).map((page) => <Link key={page} className={page === pageNumber ? "member-page-link active" : "member-page-link"} href={`/app/master-admin?page=${page}#member-directory`} aria-current={page === pageNumber ? "page" : undefined}>{page}</Link>)}
            {pageWindowEnd < totalPages && <><span className="member-page-ellipsis">…</span><Link className="member-page-link" href={`/app/master-admin?page=${totalPages}#member-directory`}>{totalPages}</Link></>}
            {pageNumber < totalPages && <Link className="member-page-link" href={`/app/master-admin?page=${pageNumber + 1}#member-directory`} aria-label="Halaman berikutnya">›</Link>}
          </div>
          <p className="member-table-foot">Halaman {pageNumber} dari {totalPages} · Maksimal 10 baris per halaman.</p>
        </>}
      </div>
    </section>

    <section className="dashboard-section" id="marketplace-foundation">
      <div className="section-heading"><div><span className="eyebrow">COMMERCE HUB</span><h2>Integrasi toko marketplace</h2></div><span className="member-status pending">Fondasi disiapkan</span></div>
      <div className="marketplace-grid">
        <article className="panel marketplace-card"><div className="marketplace-card-head"><strong>TikTok Shop</strong><span className="marketplace-mark tiktok">♪</span></div><p className="muted">Siap menampung koneksi toko terpisah melalui Partner Center setelah aplikasi dan izin API disetujui.</p><div className="marketplace-slots"><span>Slot toko 1</span><span>Slot toko 2</span></div><span className="member-status pending">Belum diotorisasi</span></article>
        <article className="panel marketplace-card"><div className="marketplace-card-head"><strong>Tokopedia</strong><span className="marketplace-mark tokopedia">T</span></div><p className="muted">Siap menampung koneksi toko terpisah melalui alur otorisasi resmi dan pemetaan identitas toko.</p><div className="marketplace-slots"><span>Slot toko 1</span><span>Slot toko 2</span></div><span className="member-status pending">Belum diotorisasi</span></article>
      </div>
      <div className="panel"><strong>Lapisan sistem</strong><p className="muted marketplace-layer">OAuth per toko · Penyimpanan token terenkripsi di server · Webhook inbox idempoten · Sync log dan retry · Mapping SKU ke produk NatusERP.</p><p className="notice-success">Tidak ada token marketplace yang disimpan di browser. Koneksi dan sinkronisasi belum dijalankan.</p></div>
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
    <p className="muted" style={{marginTop:20}}>Login: {user.email} · Akses dibatasi untuk akun Master Admin terverifikasi.</p>
  </main>;
}
