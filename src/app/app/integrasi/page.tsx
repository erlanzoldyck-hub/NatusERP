import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function MarketplaceIntegrationPage(){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)redirect("/login");
  if(user.app_metadata?.account_type==="employee")redirect("/app/me");
  const {data:membership}=await supabase.from("organization_members")
    .select("organization_id,role,organizations(name)")
    .eq("user_id",user.id).eq("status","active").limit(1).maybeSingle();
  if(!membership)redirect("/app");

  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">Commerce Hub · {membership.organizations?.[0]?.name||"Workspace"}</div></div>
      <Link className="btn secondary" href="/app">← Kembali ke workspace</Link>
    </header>
    <section className="sales-page-heading">
      <span className="eyebrow">COMMERCE HUB</span>
      <h1>Integrasi marketplace</h1>
      <p className="muted">Siapkan beberapa toko marketplace dalam satu workspace. Fondasi tampilan sudah tersedia; otorisasi dan sinkronisasi belum diaktifkan.</p>
    </section>
    <section className="dashboard-section">
      <div className="section-heading"><div><span className="eyebrow">KANAL TOKO</span><h2>Daftar marketplace</h2></div><span className="member-status pending">Fondasi disiapkan</span></div>
      <div className="marketplace-grid">
        <article className="panel marketplace-card">
          <div className="marketplace-card-head"><strong>TikTok Shop</strong><span className="marketplace-mark tiktok">♪</span></div>
          <p className="muted">Fondasi koneksi toko melalui Partner Center. Setiap toko nantinya memiliki otorisasi dan status sinkronisasi sendiri.</p>
          <div className="marketplace-slots"><span>Slot toko 1</span><span>Slot toko 2</span></div>
          <span className="member-status pending">Belum diotorisasi</span>
        </article>
        <article className="panel marketplace-card">
          <div className="marketplace-card-head"><strong>Tokopedia</strong><span className="marketplace-mark tokopedia">T</span></div>
          <p className="muted">Fondasi koneksi melalui alur otorisasi resmi, dengan identitas toko terpisah di workspace ini.</p>
          <div className="marketplace-slots"><span>Slot toko 1</span><span>Slot toko 2</span></div>
          <span className="member-status pending">Belum diotorisasi</span>
        </article>
      </div>
    </section>
    <section className="dashboard-section">
      <div className="section-heading"><div><span className="eyebrow">ARSITEKTUR KONEKSI</span><h2>Lapisan sistem</h2></div></div>
      <div className="panel">
        <p className="marketplace-layer">OAuth terpisah per toko · Kredensial terenkripsi di server · Webhook idempoten · Log sinkronisasi dan retry · Pemetaan SKU ke produk NatusERP.</p>
        <p className="notice-success">Token marketplace tidak disimpan di browser. Belum ada tombol sambungkan, impor, atau sinkronkan karena izin API dan proses backend belum aktif.</p>
      </div>
    </section>
    <section className="dashboard-section">
      <div className="panel">
        <strong>Yang akan tersedia setelah fase fondasi</strong>
        <ul className="muted">
          <li>Tambah dan kelola lebih dari satu toko untuk marketplace yang didukung.</li>
          <li>Lihat status otorisasi, masa berlaku koneksi, dan sinkronisasi.</li>
          <li>Atur pemetaan SKU toko ke katalog produk NatusERP.</li>
          <li>Jalankan sinkronisasi dengan log, retry, dan penanganan duplikasi webhook.</li>
        </ul>
      </div>
    </section>
  </main>;
}
