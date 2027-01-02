import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import "./landing.css";

const features = [
  { number: "01", title: "Kelola karyawan", text: "Simpan data tim dan informasi kompensasi dalam satu ruang kerja." },
  { number: "02", title: "Pantau persediaan", text: "Catat pergerakan stok dan jaga informasi persediaan tetap tertata." },
  { number: "03", title: "Catat penjualan", text: "Kelola transaksi penjualan dan lihat ringkasan operasional usaha." },
  { number: "04", title: "Kelola penggajian", text: "Siapkan payroll dengan komponen gaji dan status proses yang jelas." },
];

export default async function Home() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/app");

  return (
    <main className="public-site">
      <header className="public-nav">
        <Link href="/" className="public-brand">Natus<span>ERP</span></Link>
        <nav aria-label="Navigasi utama">
          <a href="#fitur">Fitur</a>
          <a href="#cara-kerja">Cara kerja</a>
        </nav>
        <div className="public-nav-actions">
          <Link className="public-login" href="/login">Masuk</Link>
          <Link className="public-button public-button-small" href="/daftar">Buat akun</Link>
        </div>
      </header>

      <section className="public-hero">
        <div className="public-hero-copy">
          <span className="public-kicker"><i /> SISTEM OPERASIONAL USAHA</span>
          <h1>Urus usaha dan tim, <em>lebih teratur.</em></h1>
          <p>NatusERP membantu menyatukan pengelolaan karyawan, stok, penjualan, dan penggajian dalam satu tempat.</p>
          <div className="public-hero-actions">
            <Link className="public-button" href="/daftar">Mulai gunakan NatusERP <span aria-hidden="true">→</span></Link>
            <Link className="public-button-ghost" href="/login">Saya sudah punya akun</Link>
          </div>
          <div className="public-trust-note"><span>✓</span> Satu ruang kerja untuk operasional harian</div>
        </div>
        <div className="public-preview" aria-label="Ilustrasi ringkasan operasional NatusERP">
          <div className="preview-window">
            <div className="preview-top"><span className="preview-brand">Natus<span>ERP</span></span><span className="preview-dot">● ● ●</span></div>
            <div className="preview-welcome"><small>RUANG KERJA</small><strong>Ringkasan operasional</strong><span>Semua aktivitas penting dalam satu tampilan.</span></div>
            <div className="preview-metrics">
              <div><small>Karyawan</small><strong>Tim</strong><i className="metric-line metric-one" /></div>
              <div><small>Persediaan</small><strong>Stok</strong><i className="metric-line metric-two" /></div>
            </div>
            <div className="preview-activity"><span className="activity-icon">✓</span><span><b>Aktivitas tercatat</b><small>Data operasional lebih tertata</small></span><span className="activity-arrow">↗</span></div>
            <div className="preview-bars"><i /><i /><i /><i /><i /><i /><i /></div>
          </div>
          <div className="preview-float"><span>✦</span><div><b>Lebih terorganisir</b><small>Kerja harian dalam satu sistem</small></div></div>
        </div>
      </section>

      <section className="public-benefit-strip">
        <div><b>Terpusat</b><span>Data operasional dalam satu tempat</span></div>
        <div><b>Terstruktur</b><span>Alur kerja lebih mudah dipantau</span></div>
        <div><b>Praktis</b><span>Akses melalui browser di perangkatmu</span></div>
      </section>

      <section className="public-features" id="fitur">
        <div className="public-section-heading"><span className="public-kicker">FITUR UTAMA</span><h2>Hal penting usaha, tertata dalam satu tempat.</h2><p>Mulai dari pengelolaan tim sampai aktivitas operasional sehari-hari.</p></div>
        <div className="public-feature-grid">
          {features.map((feature) => <article className="public-feature-card" key={feature.number}><span>{feature.number}</span><h3>{feature.title}</h3><p>{feature.text}</p><i aria-hidden="true">↗</i></article>)}
        </div>
      </section>

      <section className="public-how" id="cara-kerja">
        <div><span className="public-kicker">MULAI DENGAN MUDAH</span><h2>Siapkan ruang kerja usahamu.</h2><p>Buat akun, lengkapi informasi usaha, lalu mulai kelola aktivitas dari satu dashboard.</p></div>
        <Link className="public-button" href="/daftar">Buat akun NatusERP <span aria-hidden="true">→</span></Link>
      </section>

      <footer className="public-footer"><Link href="/" className="public-brand">Natus<span>ERP</span></Link><span>Pengelolaan usaha yang lebih tertata.</span><Link href="/login">Masuk ke akun →</Link></footer>
    </main>
  );
}
