import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";
import { CreateOrganizationForm } from "./CreateOrganizationForm";
import { ModeSwitcher } from "./ModeSwitcher";
import { GuidedTour } from "./GuidedTour";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };
type MenuKey = "home" | "sales" | "stock" | "employees" | "integrations" | "smartlink";
const menuItems: { key: MenuKey; label: string; href: string }[] = [
  { key: "home", label: "Beranda", href: "#beranda" },
  { key: "sales", label: "Penjualan", href: "/app/penjualan" },
  { key: "stock", label: "Stok", href: "/app/stok" },
  { key: "employees", label: "Karyawan", href: "/app/karyawan" },
  { key: "integrations", label: "Integrasi", href: "/app/integrasi" },
  { key: "smartlink", label: "Smart Link", href: "/app/smart-link" }
];

export default async function AppHome({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.account_type === "employee") redirect("/app/me");

  const { data: memberships } = await supabase.from("organization_members")
    .select("organization_id, role, organizations(id,name,business_mode)")
    .eq("user_id", user.id).eq("status", "active");
  const { data: isMasterAdmin } = await supabase.rpc("is_current_user_master_admin");
  const organizations = (memberships || []).map((m: any) => m.organizations).filter(Boolean);
  const activeOrg = organizations[0];
  const activeRole = memberships?.[0]?.role || "staff";

  const [{ count: productCount }, { count: salesCount }, { count: employeeCount }, { data: progressRows }] = activeOrg
    ? await Promise.all([
        supabase.from("products").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id),
        supabase.from("sales").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id),
        supabase.from("employees").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id),
        supabase.from("onboarding_progress").select("menu_key,status,current_step").eq("user_id", user.id)
      ])
    : [{ count: 0 }, { count: 0 }, { count: 0 }, { data: [] as any[] }];

  const progress = new Map((progressRows || []).map((row: any) => [row.menu_key, row]));
  const mode = activeOrg?.business_mode === "enterprise" ? "enterprise" : "umkm";
  const enterprise = mode === "enterprise";
  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">Workspace operasional</div></div>
      {activeOrg && <GuidedTour
        menuKey="home"
        initialStatus={((progress.get("home") as { status?: string } | undefined)?.status || "not_started") as any}
        initialStep={(progress.get("home") as { current_step?: number } | undefined)?.current_step || 0}
        autoStart={!progress.has("home")}
      />}
      {isMasterAdmin === true && <a className="btn secondary" href="/app/master-admin">Master Admin</a>}
      <a className="btn secondary" href="/app/pengaturan">Pengaturan</a>
      <form action={signOut}><button className="btn secondary" type="submit">Keluar</button></form>
    </header>
    {params.error && <p className="notice-error" role="alert">{params.error}</p>}
    {params.notice && <p className="notice-success" role="status">{params.notice}</p>}

    {activeOrg ? <>
      <section className="hero" id="beranda">
        <p className="hero-kicker">NatusERP · Workspace</p>
        <h1>Halo, {user.email?.split("@")[0] || "teman"} 👋</h1>
        <p>{enterprise ? "Pantau operasional, sumber daya, dan aktivitas bisnis dari satu tempat." : "Yuk, kelola usaha, penjualan, stok, dan tim dari satu tempat."}</p>
      </section>

      <section className="panel mode-panel">
        <div><span className="eyebrow">ORGANISASI AKTIF</span><h2>{activeOrg.name}</h2>{["owner", "admin"].includes(activeRole) ? <p className="muted">Hak akses: <strong>{activeRole}</strong></p> : <p className="muted">Mode sekarang: <strong>{enterprise ? "Enterprise" : "UMKM"}</strong> · {activeRole}</p>}</div>
        {["owner", "admin"].includes(activeRole)
          ? <ModeSwitcher organizationId={activeOrg.id} initialMode={mode} />
          : <p className="muted">Hubungi owner/admin untuk mengubah mode tampilan.</p>}
      </section>

      <section className="dashboard-section" id="ringkasan">
        <div className="section-heading"><div><span className="eyebrow">RINGKASAN</span><h2>{enterprise ? "Ikhtisar operasional" : "Ringkasan usaha"}</h2></div></div>
        <div className="grid">
          <article className="tile"><small>{enterprise ? "Katalog produk" : "Produk terdaftar"}</small><strong>{productCount ?? 0}</strong><p>{enterprise ? "Total produk dalam organisasi" : "Barang yang sudah kamu catat"}</p></article>
          <article className="tile"><small>{enterprise ? "Transaksi tercatat" : "Penjualan tercatat"}</small><strong>{salesCount ?? 0}</strong><p>{enterprise ? "Data transaksi tersimpan" : "Transaksi yang sudah masuk"}</p></article>
          <article className="tile"><small>{enterprise ? "Data tenaga kerja" : "Anggota tim"}</small><strong>{employeeCount ?? 0}</strong><p>{enterprise ? "Data karyawan organisasi" : "Karyawan yang sudah didaftarkan"}</p></article>
          <article className="tile"><small>Status sistem</small><strong>Terhubung</strong><p>Data tersimpan di workspace ini</p></article>
        </div>
      </section>

      <section className="menu-section" id="penjualan">
        <div className="section-heading"><div><span className="eyebrow">MENU 01</span><h2>Penjualan</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola pencatatan transaksi, kanal pembayaran, nomor bukti, dan pemantauan pendapatan." : "Catat transaksi yang terjadi dan cek berapa pemasukan tokomu."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Transaksi · Pembayaran · Rekap pendapatan" : "Catatan transaksi · Cara bayar · Total pemasukan"}</span></div><a className="btn sales-open-link" href="/app/penjualan">Buka modul Penjualan →</a></div>
      </section>

      <section className="menu-section" id="stok">
        <div className="section-heading"><div><span className="eyebrow">MENU 02</span><h2>Stok</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola master produk, saldo persediaan, batas minimum, dan riwayat pergerakan barang." : "Simpan daftar barang, cek jumlah yang tersedia, dan tandai barang yang mulai habis."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Master produk · Persediaan · Mutasi stok" : "Daftar barang · Jumlah stok · Barang masuk/keluar"}</span></div><a className="btn sales-open-link" href="/app/stok">Buka modul Stok →</a></div>
      </section>

      <section className="menu-section" id="karyawan">
        <div className="section-heading"><div><span className="eyebrow">MENU 03</span><h2>Karyawan</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola data tenaga kerja, jabatan, status hubungan kerja, dan persiapan proses payroll." : "Catat siapa saja yang bekerja di usahamu dan simpan informasi dasarnya."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Data karyawan · Status kerja · Penggajian" : "Data tim · Jabatan · Status karyawan"}</span></div><a className="btn sales-open-link" href="/app/karyawan">Buka modul Karyawan →</a><a className="btn secondary sales-open-link" href="/app/payroll">Buka modul Payroll →</a></div>
      </section>

      <section className="menu-section" id="smart-link">
        <div className="section-heading"><div><span className="eyebrow">AFFILIATE HUB</span><h2>Smart Link</h2></div><span className="member-status pending">Bertahap</span></div>
        <div className="panel menu-panel"><p>Buat dan kelola link affiliate marketplace dari satu tempat. Generator Shopee sudah disiapkan; marketplace lain menunggu verifikasi format resmi atau otorisasi API.</p><div className="module-note"><strong>Marketplace</strong><span>Shopee · Lazada · Blibli · TikTok Shop · Tokopedia</span></div><a className="btn sales-open-link" href="/app/smart-link">Buka Smart Link →</a></div>
      </section>

      <section className="menu-section" id="integrasi-marketplace">
        <div className="section-heading"><div><span className="eyebrow">COMMERCE HUB</span><h2>Integrasi marketplace</h2></div><span className="member-status pending">Fondasi disiapkan</span></div>
        <div className="panel menu-panel"><p>Siapkan koneksi beberapa toko marketplace dalam satu workspace. Otorisasi dan sinkronisasi akan diaktifkan setelah backend serta izin API siap.</p><div className="module-note"><strong>Fondasi yang disiapkan</strong><span>Toko terpisah · OAuth per toko · Token server-side · Webhook · Sinkronisasi SKU</span></div><a className="btn sales-open-link" href="/app/integrasi">Lihat integrasi marketplace →</a></div>
      </section>
    </> : <section className="panel setup-panel">
      <span className="eyebrow">LANGKAH PERTAMA</span>
      <h2>Buat organisasi pertamamu</h2>
      <p className="muted">Organisasi adalah ruang kerja untuk menyimpan data usaha. Akun pembuat otomatis menjadi owner.</p>
      <CreateOrganizationForm />
    </section>}

    {activeOrg && <footer className="workspace-footer">
      <p><strong>Terima kasih sudah menggunakan NatusERP.</strong> Dukungan seikhlasnya membantu pengembangan dan pemeliharaan aplikasi ini.</p>
      <a className="workspace-footer-link" href="https://fixkembalian.pages.dev" target="_blank" rel="noopener noreferrer">
        Kenali FixKembalian <span aria-hidden="true">↗</span>
      </a>
      <span className="workspace-footer-note">Solusi cashback dan pengelolaan komisi affiliate.</span>
    </footer>}

    <nav className="nav" aria-label="Menu utama"><div className="nav-inner">{menuItems.map((item, index) => <a className={index === 0 ? "active" : ""} href={item.href} key={item.key}>{item.label}</a>)}</div></nav>
  </main>;
}
