"use client";

import { useCallback, useEffect, useState } from "react";
import { saveTourProgress } from "./actions";

type MenuKey = "home" | "sales" | "stock" | "employees";
type Status = "not_started" | "in_progress" | "skipped" | "completed";
type GuideStep = { title: string; body: string; target: string; align?: "top" | "bottom" };

const guides: Record<MenuKey, { title: string; steps: GuideStep[] }> = {
  home: { title: "Kenalan dengan Beranda", steps: [
    { title: "Ringkasan usaha", body: "Lihat gambaran singkat usaha dan jumlah produk yang sudah dicatat.", target: ".dashboard-section .grid" },
    { title: "Pilih menu", body: "Pindah pekerjaan lewat navigasi Beranda, Penjualan, Stok, dan Karyawan di bagian bawah.", target: ".nav-inner", align: "top" },
    { title: "Atur cara kerja", body: "Pilih Mode UMKM untuk tampilan sederhana atau Enterprise untuk informasi lebih lengkap.", target: ".mode-panel" }
  ]},
  sales: { title: "Panduan Penjualan", steps: [
    { title: "Buka Penjualan", body: "Pilih menu Penjualan dari navigasi bawah untuk menuju area transaksi.", target: '.nav a[href="#penjualan"]', align: "top" },
    { title: "Catat transaksi", body: "Area ini menjadi tempat mencatat penjualan yang terjadi di tokomu.", target: "#penjualan .menu-panel" },
    { title: "Panduan Penjualan", body: "Buka kembali panduan ini kapan saja untuk mengingat alur kerja.", target: "#penjualan .tour-launcher" }
  ]},
  stock: { title: "Panduan Stok", steps: [
    { title: "Buka Stok", body: "Pilih menu Stok dari navigasi bawah untuk menuju pengelolaan barang.", target: '.nav a[href="#stok"]', align: "top" },
    { title: "Daftarkan produk", body: "Area ini menjadi tempat mengenali daftar barang dan jumlah yang tersedia.", target: "#stok .menu-panel" },
    { title: "Ulangi panduan", body: "Panduan Stok bisa dibuka kembali kapan saja dari bagian ini.", target: "#stok .tour-launcher" }
  ]},
  employees: { title: "Panduan Karyawan", steps: [
    { title: "Buka Karyawan", body: "Pilih menu Karyawan dari navigasi bawah untuk menuju data tim.", target: '.nav a[href="#karyawan"]', align: "top" },
    { title: "Simpan data tim", body: "Area ini menjadi tempat menyimpan informasi dasar karyawan.", target: "#karyawan .menu-panel" },
    { title: "Ulangi panduan", body: "Kamu bisa membuka panduan Karyawan lagi kapan saja.", target: "#karyawan .tour-launcher" }
  ]}
};

export function GuidedTour({ menuKey, initialStatus, initialStep, autoStart = false }: {
  menuKey: MenuKey; initialStatus: Status; initialStep: number; autoStart?: boolean;
}) {
  const guide = guides[menuKey];
  const [status, setStatus] = useState<Status>(initialStatus);
  const [step, setStep] = useState(Math.max(0, Math.min(initialStep, guide.steps.length - 1)));
  const [open, setOpen] = useState(autoStart);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [position, setPosition] = useState<{ top: number; left: number; side: "top" | "bottom" } | null>(null);
  const current = guide.steps[step];

  const clearSpotlight = useCallback(() => {
    document.querySelectorAll<HTMLElement>("[data-tour-active='true']").forEach((el) => {
      el.removeAttribute("data-tour-active");
    });
  }, []);

  useEffect(() => {
    if (!open) { clearSpotlight(); setPosition(null); return; }
    let frame = 0;
    const place = (shouldScroll = false) => {
      clearSpotlight();
      const target = document.querySelector<HTMLElement>(current.target);
      if (!target) { setPosition(null); return; }
      target.setAttribute("data-tour-active", "true");
      if (shouldScroll && !target.closest(".nav")) target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });

      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = target.getBoundingClientRect();
        const viewport = window.visualViewport;
        const width = Math.min(340, window.innerWidth - 24);
        const height = 205;
        const viewportHeight = viewport?.height ?? window.innerHeight;
        const viewportTop = viewport?.offsetTop ?? 0;
        const bottomNav = document.querySelector<HTMLElement>(".nav")?.getBoundingClientRect();
        const safeBottom = bottomNav && bottomNav.top < viewportHeight ? viewportHeight - bottomNav.height - 10 : viewportHeight - 12;
        const belowSpace = safeBottom - rect.bottom;
        const aboveSpace = rect.top - viewportTop;
        const side = current.align === "top" ? (aboveSpace >= height + 12 ? "top" : "bottom")
          : current.align === "bottom" ? (belowSpace >= height + 12 ? "bottom" : "top")
          : belowSpace >= height + 12 || belowSpace >= aboveSpace ? "bottom" : "top";
        const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12));
        const rawTop = side === "bottom" ? rect.bottom + 12 : rect.top - height - 12;
        const top = Math.max(viewportTop + 8, Math.min(rawTop, safeBottom - height));
        setPosition({ top, left, side });
      });
    };
    const delayed = window.setTimeout(() => place(true), 90);
    const reposition = () => place(false);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    window.visualViewport?.addEventListener("resize", reposition);
    window.visualViewport?.addEventListener("scroll", reposition);
    return () => {
      window.clearTimeout(delayed);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      window.visualViewport?.removeEventListener("resize", reposition);
      window.visualViewport?.removeEventListener("scroll", reposition);
      clearSpotlight();
    };
  }, [open, current.target, current.align, clearSpotlight]);

  async function persist(nextStatus: "in_progress" | "skipped" | "completed", nextStep: number) {
    setBusy(true);
    setError("");
    try {
      await saveTourProgress(menuKey, nextStatus, nextStep);
      setStatus(nextStatus);
      setStep(Math.min(nextStep, guide.steps.length - 1));
      setOpen(nextStatus === "in_progress");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Progress belum berhasil disimpan.");
    } finally {
      setBusy(false);
    }
  }

  const startOrReplay = () => void persist("in_progress", 0);
  const resume = () => {
    setStep(Math.min(step, guide.steps.length - 1));
    setOpen(true);
    if (status !== "in_progress") void persist("in_progress", step);
  };

  return <>
    <section className="tour-launcher" aria-label={guide.title}>
      <div className="tour-launcher-copy">
        <span className="eyebrow">PANDUAN MENU</span>
        <strong>{guide.title}</strong>
        <span className="muted">{status === "completed" ? "Panduan sudah selesai. Bisa dibuka lagi kapan saja." : status === "skipped" ? "Panduan dilewati. Kamu bisa melanjutkan kapan saja." : status === "in_progress" ? "Panduan tersimpan. Lanjutkan dari langkah terakhir." : "Panduan singkat untuk mengenal menu ini."}</span>
      </div>
      <div className="tour-launcher-actions">
        {status === "in_progress" && <button className="btn" type="button" onClick={resume} disabled={busy}>Lanjutkan</button>}
        {status !== "in_progress" && <button className="btn" type="button" onClick={resume} disabled={busy}>{status === "completed" ? "Lihat panduan" : "Mulai panduan"}</button>}
        <button className="btn secondary" type="button" onClick={startOrReplay} disabled={busy}>↻ Ulangi panduan</button>
      </div>
    </section>

    {open && position && <aside className={`tour-popover tour-popover-${position.side}`} role="dialog" aria-labelledby={`tour-title-${menuKey}`} style={{ top: position.top, left: position.left }}>
      <span className="tour-caret" aria-hidden="true" />
      <div className="tour-popover-head">
        <span className="eyebrow">PANDUAN {step + 1}/{guide.steps.length}</span>
        <button className="tour-close" type="button" aria-label="Tutup panduan" onClick={() => setOpen(false)}>×</button>
      </div>
      <h3 id={`tour-title-${menuKey}`}>{current.title}</h3>
      <p>{current.body}</p>
      <div className="tour-popover-footer">
        <span>{step + 1} dari {guide.steps.length}</span>
        <div className="tour-actions">
          <button className="btn secondary" type="button" onClick={() => void persist("skipped", step)} disabled={busy}>Skip</button>
          <button className="btn" type="button" onClick={() => step + 1 < guide.steps.length ? void persist("in_progress", step + 1) : void persist("completed", guide.steps.length)} disabled={busy}>
            {busy ? <><span className="spinner" /> Simpan</> : step + 1 < guide.steps.length ? "Next →" : "Selesai"}
          </button>
        </div>
      </div>
      {error && <p className="tour-error" role="alert">{error}</p>}
    </aside>}
    {open && !position && <div className="tour-locating" role="status">Menyiapkan panduan…</div>}
  </>;
}
