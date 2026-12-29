import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createOrganization, signOut } from "./actions";

type Props = { searchParams: Promise<{ error?: string; notice?: string }> };

const modules = [
  ["Penjualan","Catat transaksi dan pantau pemasukan.","01"],
  ["Stok","Kelola produk, persediaan, dan pergerakan stok.","02"],
  ["Karyawan","Data karyawan dan operasional HR.","03"],
  ["Laporan","Ringkasan aktivitas bisnis.","04"]
];

export default async function AppHome({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: memberships } = await supabase.from("organization_members")
    .select("organization_id, role, organizations(id,name,business_mode)")
    .eq("user_id", user.id).eq("status","active");
  const organizations = (memberships || []).map((m: any) => m.organizations).filter(Boolean);
  const activeOrg = organizations[0];
  const { count: productCount } = activeOrg
    ? await supabase.from("products").select("*",{count:"exact",head:true}).eq("organization_id",activeOrg.id)
    : { count: 0 };

  return <main className="shell">
    <header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">Workspace operasional</div></div>
      <form action={signOut}><button className="btn secondary" type="submit">Keluar</button></form>
    </header>
    <section className="hero">
      <p style={{fontSize:12,letterSpacing:1,textTransform:"uppercase",marginBottom:10}}>NatusERP · Workspace</p>
      <h1>Halo, {user.email?.split("@")[0] || "teman"} 👋</h1>
      <p>Kelola bisnis, stok, penjualan, dan tim dalam satu dashboard yang mudah dipahami.</p>
    </section>
    {params.error && <p role="alert" style={{color:"#b42318"}}>{params.error}</p>}
    {params.notice && <p role="status" style={{color:"#176b4a"}}>{params.notice}</p>}
    {activeOrg ? <>
      <section className="panel">
        <div className="muted">Organisasi aktif</div><h2 style={{fontFamily:"Manrope",margin:"6px 0"}}>{activeOrg.name}</h2>
        <p className="muted">Mode {activeOrg.business_mode === "enterprise" ? "Enterprise" : "UMKM"} · {memberships?.[0]?.role}</p>
      </section>
      <h2 className="section-title">Ringkasan</h2>
      <div className="grid">
        <article className="tile"><small>Produk terdaftar</small><strong>{productCount ?? 0}</strong><p>Data stok dari organisasi ini</p></article>
        <article className="tile"><small>Modul aktif</small><strong>4</strong><p>Fondasi UMKM</p></article>
        <article className="tile"><small>Pengguna</small><strong>1+</strong><p>Akses berbasis keanggotaan</p></article>
        <article className="tile"><small>Status sistem</small><strong>Terhubung</strong><p>Supabase Auth & database</p></article>
      </div>
      <h2 className="section-title">Menu utama</h2>
      <div className="grid">{modules.map(([name,desc,num])=><article className="tile" key={num}><small>MODUL {num}</small><strong>{name}</strong><p>{desc}</p></article>)}</div>
    </> : <section className="panel">
      <h2 style={{fontFamily:"Manrope",marginTop:0}}>Buat organisasi pertama</h2>
      <p className="muted" style={{marginBottom:18}}>Organisasi memisahkan data setiap perusahaan. Akun pembuat otomatis menjadi owner.</p>
      <form action={createOrganization} className="form">
        <label className="muted">Nama usaha / perusahaan</label><input className="input" name="name" placeholder="Contoh: Toko Natus" minLength={2} required />
        <label className="muted">Slug organisasi (huruf kecil, angka, tanda -)</label><input className="input" name="slug" placeholder="toko-natus" pattern="[a-z0-9][a-z0-9-]{1,58}[a-z0-9]" required />
        <button className="btn" type="submit">Buat organisasi</button>
      </form>
    </section>}
    <nav className="nav"><div className="nav-inner"><a className="active" href="/app">Beranda</a><a href="/app#penjualan">Penjualan</a><a href="/app#stok">Stok</a><a href="/app#karyawan">Karyawan</a></div></nav>
  </main>;
}
