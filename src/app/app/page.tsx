import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";
import { CreateOrganizationForm } from "./CreateOrganizationForm";
import { ModeSwitcher } from "./ModeSwitcher";
import { GuidedTour } from "./GuidedTour";
import { getOrganizationContext } from "./organization-context";
import { selectOrganization } from "./organization-actions";
import { AffiliateLinkBox } from "./AffiliateLinkBox";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };
type MenuKey = "home" | "sales" | "stock" | "employees";
const menuItems: { key: MenuKey; label: string; href: string }[] = [
  { key: "home", label: "Beranda", href: "#beranda" },
  { key: "sales", label: "Penjualan", href: "/app/penjualan" },
  { key: "stock", label: "Stok", href: "/app/stok" },
  { key: "employees", label: "Karyawan", href: "/app/karyawan" }
];

export default async function AppHome({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.account_type === "employee") redirect("/app/me");

  const { data: isMasterAdmin } = await supabase.rpc("is_current_user_master_admin");
  const { memberships, membership, organization: activeOrg } = await getOrganizationContext(supabase, user.id);
  const organizations = memberships.map((item: any) => item.organizations).filter(Boolean);
  const activeRole = membership?.role || "staff";

  const canSeeHris = ["owner", "admin", "hr"].includes(activeRole);
  const canSeeOperational = ["owner", "admin", "manager", "staff"].includes(activeRole);
  const visibleMenuItems = menuItems.filter(item => item.key === "home" || (canSeeOperational && (item.key === "sales" || item.key === "stock")) || (canSeeHris && item.key === "employees"));
  const [productResult, salesResult, employeeResult, payrollResult, progressResult] = activeOrg
    ? await Promise.all([
        canSeeOperational
          ? supabase.from("products").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id)
          : Promise.resolve({ count: null, error: null }),
        canSeeOperational
          ? supabase.from("sales").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id)
          : Promise.resolve({ count: null, error: null }),
        canSeeHris
          ? supabase.from("employees").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id)
          : Promise.resolve({ count: null, error: null }),
        canSeeHris
          ? supabase.from("payroll_runs").select("*", { count: "exact", head: true }).eq("organization_id", activeOrg.id)
          : Promise.resolve({ count: null, error: null }),
        supabase.from("onboarding_progress").select("menu_key,status,current_step").eq("user_id", user.id)
      ])
    : [
        { count: 0, error: null }, { count: 0, error: null }, { count: null, error: null },
        { count: null, error: null }, { data: [] as any[], error: null }
      ];
  const productCount = productResult.count;
  const salesCount = salesResult.count;
  const employeeCount = employeeResult.count;
  const payrollCount = payrollResult.count;
  const dashboardHasError = Boolean(productResult.error || salesResult.error || employeeResult.error || payrollResult.error || progressResult.error);
  const progressRows = progressResult.data;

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
        <div><span className="eyebrow">ORGANISASI AKTIF</span><h2>{activeOrg.name}</h2>{organizations.length > 1 && <form action={selectOrganization} className="organization-switcher"><label htmlFor="active-organization">Pindah workspace</label><select id="active-organization" name="organization_id" defaultValue={activeOrg.id}>{organizations.map((org: any) => <option key={org.id} value={org.id}>{org.name}</option>)}</select><button className="btn secondary" type="submit">Ganti</button></form>}{["owner", "admin"].includes(activeRole) ? <p className="muted">Hak akses: <strong>{activeRole}</strong></p> : <p className="muted">Mode sekarang: <strong>{enterprise ? "Enterprise" : "UMKM"}</strong> · {activeRole}</p>}</div>
        {["owner", "admin"].includes(activeRole)
          ? <ModeSwitcher organizationId={activeOrg.id} initialMode={mode} />
          : <p className="muted">Hubungi owner/admin untuk mengubah mode tampilan.</p>}
      </section>

      <section className="dashboard-section" id="ringkasan">
        <div className="section-heading"><div><span className="eyebrow">RINGKASAN</span><h2>{enterprise ? "Ikhtisar operasional" : "Ringkasan usaha"}</h2></div></div>
        <div className="grid">
          {canSeeOperational && <><article className="tile"><small>{enterprise ? "Katalog produk" : "Produk terdaftar"}</small><strong>{productCount ?? 0}</strong><p>{enterprise ? "Total produk dalam organisasi" : "Barang yang sudah kamu catat"}</p></article>
          <article className="tile"><small>{enterprise ? "Transaksi tercatat" : "Penjualan tercatat"}</small><strong>{salesCount ?? 0}</strong><p>{enterprise ? "Data transaksi tersimpan" : "Transaksi yang sudah masuk"}</p></article></>}
          {canSeeHris && <><article className="tile"><small>{enterprise ? "Data tenaga kerja" : "Anggota tim"}</small><strong>{employeeCount ?? "—"}</strong><p>Karyawan yang terdaftar</p></article>
          <article className="tile"><small>Payroll tercatat</small><strong>{payrollCount ?? "—"}</strong><p>Periode penggajian tersimpan</p></article></>}
        </div>
      </section>

      {canSeeOperational && <section className="menu-section" id="penjualan">
        <div className="section-heading"><div><span className="eyebrow">MENU 01</span><h2>Penjualan</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola pencatatan transaksi, kanal pembayaran, nomor bukti, dan pemantauan pendapatan." : "Catat transaksi yang terjadi dan cek berapa pemasukan tokomu."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Transaksi · Pembayaran · Rekap pendapatan" : "Catatan transaksi · Cara bayar · Total pemasukan"}</span></div><a className="btn sales-open-link" href="/app/penjualan">Buka modul Penjualan →</a></div>
      </section>}
      {canSeeOperational && <section className="menu-section" id="stok">
        <div className="section-heading"><div><span className="eyebrow">MENU 02</span><h2>Stok</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola master produk, saldo persediaan, batas minimum, dan riwayat pergerakan barang." : "Simpan daftar barang, cek jumlah yang tersedia, dan tandai barang yang mulai habis."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Master produk · Persediaan · Mutasi stok" : "Daftar barang · Jumlah stok · Barang masuk/keluar"}</span></div><a className="btn sales-open-link" href="/app/stok">Buka modul Stok →</a></div>
      </section>}
      {canSeeHris && <section className="menu-section" id="karyawan">
        <div className="section-heading"><div><span className="eyebrow">MENU 03</span><h2>Karyawan</h2></div></div>
        <div className="panel menu-panel"><p>{enterprise ? "Kelola data tenaga kerja, jabatan, status hubungan kerja, dan persiapan proses payroll." : "Catat siapa saja yang bekerja di usahamu dan simpan informasi dasarnya."}</p><div className="module-note"><strong>Yang bisa kamu kelola</strong><span>{enterprise ? "Data karyawan · Status kerja · Penggajian" : "Data tim · Jabatan · Status karyawan"}</span></div><a className="btn sales-open-link" href="/app/karyawan">Buka modul Karyawan →</a><a className="btn secondary sales-open-link" href="/app/payroll">Buka modul Payroll →</a></div>
      </section>}
      {canSeeHris && <section className="menu-section" id="hris">
        <div className="section-heading"><div><span className="eyebrow">MENU 04</span><h2>HRIS</h2></div></div>
        <div className="grid">
          <article className="panel menu-panel"><h3>Absensi & cuti</h3><p>Catat kehadiran, izin, dan proses persetujuan cuti tim.</p><a className="btn sales-open-link" href="/app/absensi">Buka Absensi & Cuti →</a></article>
          <article className="panel menu-panel"><h3>Payroll</h3><p>Kelola draft penggajian, persetujuan, dan status pembayaran.</p><a className="btn sales-open-link" href="/app/payroll">Buka Payroll →</a></article>
        </div>
      </section>}
      {dashboardHasError && <p className="notice-error" role="status">Sebagian ringkasan belum berhasil dimuat. Buka modul terkait untuk memeriksa akses atau koneksi data.</p>}

      <section className="menu-section" id="dukungan-natuserp">
        <div className="section-heading"><div><span className="eyebrow">DUKUNG PENGEMBANGAN</span><h2>Dukung NatusERP lewat Shopee</h2></div></div>
        <div className="panel menu-panel">
          <p>NatusERP tetap gratis. Jika kamu ingin belanja di Shopee, gunakan tautan yang dibuat di sini. Komisi affiliate yang memenuhi syarat membantu RakitLabs merawat dan mengembangkan NatusERP, tanpa biaya tambahan untuk pembeli.</p>
          <AffiliateLinkBox />
        </div>
      </section>

    </> : <section className="panel setup-panel">
      <span className="eyebrow">LANGKAH PERTAMA</span>
      <h2>Buat organisasi pertamamu</h2>
      <p className="muted">Organisasi adalah ruang kerja untuk menyimpan data usaha. Akun pembuat otomatis menjadi owner.</p>
      <CreateOrganizationForm />
    </section>}


    <nav className="nav" aria-label="Menu utama"><div className="nav-inner">{visibleMenuItems.map((item, index) => <a className={index === 0 ? "active" : ""} href={item.href} key={item.key}>{item.label}</a>)}</div></nav>
  </main>;
}
