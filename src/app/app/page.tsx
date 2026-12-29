import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createOrganization, setBusinessMode, signOut } from "./actions";
import { GuidedTour } from "./GuidedTour";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };
type MenuKey = "home" | "sales" | "stock" | "employees";
const menuItems: { key: MenuKey; label: string; href: string }[] = [
  { key: "home", label: "Beranda", href: "#beranda" },
  { key: "sales", label: "Penjualan", href: "#penjualan" },
  { key: "stock", label: "Stok", href: "#stok" },
  { key: "employees", label: "Karyawan", href: "#karyawan" }
];

export default async function AppHome({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: memberships } = await supabase.from("organization_members")
    .select("organization_id, role, organizations(id,name,business_mode)")
    .eq("user_id", user.id).eq("status", "active");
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
  const tour = (key: MenuKey) => {
    const saved = progress.get(key) as { status?: string; current_step?: number } | undefined;
    return <GuidedTour menuKey={key} initialStatus={(saved?.status || "not_started") as any} initialStep={saved?.current_step || 0} />;
  };

  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">Workspace operasional</div></div>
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
        <div><span className="eyebrow">ORGANISASI AKTIF</span><h2>{activeOrg.name}</h2><p className="muted">Mode sekarang: <strong>{enterprise ? "Enterprise" : "UMKM"}</strong> · {activeRole}</p></div>
        {["owner", "admin"].includes(activeRole) ? <form action={setBusinessMode} className="mode-switch">
          <input type="hidden" name="organizationId" value={activeOrg.id} />
          <button className={enterprise ? "btn secondary" : "btn"} name="mode" value="umkm" type="submit" aria-pressed={!enterprise}>Mode UMKM</button>
          <button className={enterprise ? "btn" : "btn secondary"} name="mode" value="enterprise" type="submit" aria-pressed={enterprise}>Mode Enterprise</button>
        </form> : <p className="muted">Hubungi owner/admin untuk mengubah mode tampilan.</p>}
      </section>

      <section className="dashboard-section">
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
        <div className="panel menu-panel"><p>{enterprise ? "Kelola pencatatan transaksi, kanal pembayaran, nomor bukti, dan pemantauan pendapatan." : "Catat transaksi yang terjadi dan cek berapa pemasukan tokomu."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Transaksi · Pembayaran · Rekap pendapatan" : "Catatan transaksi · Cara bayar · Total pemasukan"}</span></div></div>
        {tour("sales")}
      </section>

      <section className="menu-section" id="stok">
        <div className="section-heading"><div><span className="eyebrow">MENU 02</span><h2>Stok</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola master produk, saldo persediaan, batas minimum, dan riwayat pergerakan barang." : "Simpan daftar barang, cek jumlah yang tersedia, dan tandai barang yang mulai habis."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Master produk · Persediaan · Mutasi stok" : "Daftar barang · Jumlah stok · Barang masuk/keluar"}</span></div></div>
        {tour("stock")}
      </section>

      <section className="menu-section" id="karyawan">
        <div className="section-heading"><div><span className="eyebrow">MENU 03</span><h2>Karyawan</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola data tenaga kerja, jabatan, status hubungan kerja, dan persiapan proses payroll." : "Catat siapa saja yang bekerja di usahamu dan simpan informasi dasarnya."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Data karyawan · Status kerja · Penggajian" : "Data tim · Jabatan · Status karyawan"}</span></div></div>
        {tour("employees")}
      </section>

      <section className="menu-section" id="panduan-beranda">
        <div className="section-heading"><div><span className="eyebrow">MULAI DI SINI</span><h2>Panduan Beranda</h2></div></div>
        {tour("home")}
      </section>
    </> : <section className="panel setup-panel">
      <span className="eyebrow">LANGKAH PERTAMA</span>
      <h2>Buat organisasi pertamamu</h2>
      <p className="muted">Organisasi adalah ruang kerja untuk menyimpan data usaha. Akun pembuat otomatis menjadi owner.</p>
      <form action={createOrganization} className="form">
        <label className="muted" htmlFor="org-name">Nama usaha / perusahaan</label><input id="org-name" className="input" name="name" placeholder="Contoh: Toko Natus" minLength={2} required />
        <label className="muted" htmlFor="org-slug">Alamat singkat organisasi</label><input id="org-slug" className="input" name="slug" placeholder="toko-natus" pattern="[a-z0-9][a-z0-9-]{1,58}[a-z0-9]" required />
        <button className="btn" type="submit">Buat organisasi</button>
      </form>
    </section>}

    <nav className="nav" aria-label="Menu utama"><div className="nav-inner">{menuItems.map((item, index) => <a className={index === 0 ? "active" : ""} href={item.href} key={item.key}>{item.label}</a>)}</div></nav>
  </main>;
}
