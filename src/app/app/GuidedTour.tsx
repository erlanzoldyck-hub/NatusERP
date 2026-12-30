"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
    { title: "Kenali halaman Penjualan", body: "Ini halaman untuk mencatat transaksi dan melihat ringkasan penjualan.", target: ".sales-page-heading" },
    { title: "Catat transaksi", body: "Pilih produk, masukkan jumlah, metode pembayaran, lalu simpan transaksi.", target: ".sales-create" },
    { title: "Periksa riwayat", body: "Transaksi yang tersimpan bisa kamu periksa kembali di bagian riwayat ini.", target: ".sales-list" }
  ]},
  stock: { title: "Panduan Stok", steps: [
    { title: "Kenali halaman Stok", body: "Di sini kamu bisa melihat ringkasan dan daftar barang.", target: ".sales-page-heading" },
    { title: "Kelola produk", body: "Tekan Tambah produk untuk mencatat barang. Isi nama, harga jual, dan satuan; data lain boleh dilewati.", target: ".stock-add-panel" },
    { title: "Atur jumlah stok", body: "Gunakan Tambah / kurangi stok untuk mencatat barang datang atau barang keluar. Riwayatnya ada di bagian Mutasi terbaru.", target: ".stock-movement-form-panel" }
  ]},
  employees: { title: "Panduan Karyawan", steps: [
    { title: "Kenali halaman Karyawan", body: "Halaman ini menyimpan data dasar dan informasi kerja anggota tim.", target: ".sales-page-heading" },
    { title: "Tambah data karyawan", body: "Isi informasi karyawan pada formulir ini. Kolom yang tersedia mengikuti hak aksesmu.", target: ".sales-form-grid" },
    { title: "Tinjau data tim", body: "Daftar karyawan tersimpan akan ditampilkan di area workspace ini.", target: ".sales-workspace" }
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
  const popoverRef = useRef<HTMLElement>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const current = guide.steps[step];

  const clearSpotlight = useCallback(() => {
    document.querySelectorAll<HTMLElement>("[data-tour-active='true']").forEach((el) => el.removeAttribute("data-tour-active"));
  }, []);

  useEffect(() => {
    if (!open) { clearSpotlight(); setPosition(null); setError(""); return; }
    let frame = 0;
    let scrollTimer = 0;
    const place = (shouldScroll = false) => {
      clearSpotlight();
      let target: HTMLElement | null = null;
      try { target = document.querySelector<HTMLElement>(current.target); } catch { target = null; }
      if (!target || !target.isConnected) {
        setPosition({ top: (window.visualViewport?.offsetTop ?? 0) + 16, left: 12, side: "bottom" });
        setError(`Target panduan tidak ditemukan: ${current.target}`);
        return;
      }
      setError("");
      target.setAttribute("data-tour-active", "true");
      if (shouldScroll && !target.closest(".nav")) {
        target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      }

      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = target!.getBoundingClientRect();
        const vv = window.visualViewport;
        const viewportTop = vv?.offsetTop ?? 0;
        const viewportHeight = vv?.height ?? window.innerHeight;
        const viewportWidth = vv?.width ?? window.innerWidth;
        const viewportLeft = vv?.offsetLeft ?? 0;
        const margin = 12;
        const width = Math.min(340, Math.max(220, viewportWidth - margin * 2));
        const bottomNav = document.querySelector<HTMLElement>(".nav")?.getBoundingClientRect();
        const safeBottom = bottomNav && bottomNav.top < viewportTop + viewportHeight
          ? Math.min(viewportTop + viewportHeight - margin, bottomNav.top - 8)
          : viewportTop + viewportHeight - margin;
        const left = Math.max(viewportLeft + margin, Math.min(rect.left + rect.width / 2 - width / 2, viewportLeft + viewportWidth - width - margin));
        const availableBelow = safeBottom - rect.bottom - 12;
        const availableAbove = rect.top - viewportTop - 12;
        const estimatedHeight = popoverRef.current?.offsetHeight || 190;
        const preferTop = current.align === "top";
        let side: "top" | "bottom";
        if (preferTop) side = availableAbove >= estimatedHeight || availableAbove > availableBelow ? "top" : "bottom";
        else if (current.align === "bottom") side = availableBelow >= estimatedHeight || availableBelow >= availableAbove ? "bottom" : "top";
        else side = availableBelow >= estimatedHeight || availableBelow >= availableAbove ? "bottom" : "top";
        const rawTop = side === "bottom" ? rect.bottom + 12 : rect.top - estimatedHeight - 12;
        const top = Math.max(viewportTop + margin, Math.min(rawTop, safeBottom - estimatedHeight));
        setPosition({ top, left, side });
      });
    };
    scrollTimer = window.setTimeout(() => place(true), 80);
    const reposition = () => place(false);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    vvListener("add", reposition);
    return () => {
      window.clearTimeout(scrollTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      vvListener("remove", reposition);
      clearSpotlight();
    };
  }, [open, current.target, current.align, clearSpotlight]);

  function vvListener(action: "add" | "remove", listener: () => void) {
    const vv = window.visualViewport;
    if (!vv) return;
    if (action === "add") { vv.addEventListener("resize", listener); vv.addEventListener("scroll", listener); }
    else { vv.removeEventListener("resize", listener); vv.removeEventListener("scroll", listener); }
  }

  function persist(nextStatus: "in_progress" | "skipped" | "completed", nextStep: number) {
    const safeStep = Math.min(nextStep, guide.steps.length - 1);
    // Update the interface immediately; network persistence is deliberately not awaited by the UI.
    setError("");
    setStatus(nextStatus);
    setStep(safeStep);
    setOpen(nextStatus === "in_progress");

    // Serialize writes so a slower earlier request cannot overwrite a newer step.
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        await saveTourProgress(menuKey, nextStatus, nextStep);
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Progress belum berhasil disimpan. Coba ulangi panduan.");
      });
  }

  const startOrReplay = () => void persist("in_progress", 0);

  return <>
    <div className="tour-header-control" data-tour-status={status}>
      <button className="tour-repeat-button" type="button" onClick={startOrReplay} aria-label="Ulangi panduan">
        <span aria-hidden="true">↻</span> Ulangi panduan
      </button>
    </div>

    {open && <aside ref={popoverRef} className={`tour-popover tour-popover-${position?.side || "bottom"}`} role="dialog" aria-labelledby={`tour-title-${menuKey}`} style={position ? { top: position.top, left: position.left } : { top: 12, left: 12, visibility: "hidden" }}>
      <span className="tour-caret" aria-hidden="true" />
      <div className="tour-popover-head">
        <span className="eyebrow">PANDUAN {step + 1}/{guide.steps.length}</span>
        <button className="tour-close" type="button" aria-label="Tutup panduan" onClick={() => persist("skipped", step)}>×</button>
      </div>
      <h3 id={`tour-title-${menuKey}`}>{current.title}</h3>
      <p>{current.body}</p>
      <div className="tour-popover-footer">
        <span>{step + 1} dari {guide.steps.length}</span>
        <div className="tour-actions">
          <button className="btn secondary" type="button" onClick={() => persist("skipped", step)}>Skip</button>
          <button className="btn" type="button" onClick={() => step + 1 < guide.steps.length ? persist("in_progress", step + 1) : persist("completed", guide.steps.length)}>
            {step + 1 < guide.steps.length ? "Next →" : "Selesai"}
          </button>
        </div>
      </div>
      {error && <p className="tour-error" role="alert">{error}</p>}
    </aside>}
  </>;
}
