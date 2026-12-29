"use client";

import { useState } from "react";
import { saveTourProgress } from "./actions";

type MenuKey = "home" | "sales" | "stock" | "employees";
type Status = "not_started" | "in_progress" | "skipped" | "completed";

const guides: Record<MenuKey, { title: string; steps: { title: string; body: string }[] }> = {
  home: { title: "Kenalan dengan Beranda", steps: [
    { title: "Ringkasan usaha", body: "Lihat gambaran singkat usaha dan jumlah produk yang sudah dicatat." },
    { title: "Pilih menu", body: "Gunakan empat menu utama untuk berpindah pekerjaan." },
    { title: "Atur cara kerja", body: "Pilih Mode UMKM untuk tampilan sederhana atau Enterprise untuk informasi lebih lengkap." }
  ]},
  sales: { title: "Panduan Penjualan", steps: [
    { title: "Catat transaksi", body: "Menu ini menjadi tempat mencatat penjualan yang terjadi di tokomu." },
    { title: "Pilih pembayaran", body: "Siapkan pilihan tunai, transfer, atau QRIS saat fitur transaksi diaktifkan." },
    { title: "Pantau pemasukan", body: "Periksa daftar transaksi dan total penjualan untuk memantau pemasukan usaha." }
  ]},
  stock: { title: "Panduan Stok", steps: [
    { title: "Daftarkan produk", body: "Masukkan nama barang, satuan, dan harga agar produk mudah dikenali." },
    { title: "Perbarui jumlah", body: "Catat barang masuk, barang keluar, atau koreksi stok dengan alasan yang jelas." },
    { title: "Cek stok menipis", body: "Bandingkan jumlah stok dengan batas minimum agar tahu barang yang perlu ditambah." }
  ]},
  employees: { title: "Panduan Karyawan", steps: [
    { title: "Simpan data tim", body: "Catat nama, jabatan, dan informasi dasar karyawan." },
    { title: "Pantau status kerja", body: "Gunakan status aktif, tidak aktif, atau kontrak sesuai kondisi." },
    { title: "Siapkan penggajian", body: "Data karyawan menjadi dasar untuk menyiapkan proses penggajian berikutnya." }
  ]}
};

export function GuidedTour({ menuKey, initialStatus, initialStep }: {
  menuKey: MenuKey; initialStatus: Status; initialStep: number;
}) {
  const [status, setStatus] = useState<Status>(initialStatus);
  const [step, setStep] = useState(Math.min(initialStep, guides[menuKey].steps.length - 1));
  const [open, setOpen] = useState(initialStatus === "in_progress");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const guide = guides[menuKey];
  const current = guide.steps[step];

  async function persist(nextStatus: "in_progress" | "skipped" | "completed", nextStep: number) {
    setBusy(true); setError("");
    try {
      await saveTourProgress(menuKey, nextStatus, nextStep);
      setStatus(nextStatus);
      setStep(Math.min(nextStep, guide.steps.length - 1));
      setOpen(nextStatus === "in_progress");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Progress belum berhasil disimpan.");
    } finally { setBusy(false); }
  }

  return <section className="tour-card" aria-label={guide.title}>
    <div className="tour-heading">
      <div><span className="eyebrow">PANDUAN MENU</span><h3>{guide.title}</h3></div>
      <button className="btn secondary tour-replay" type="button" onClick={() => void persist("in_progress", 0)} disabled={busy}>↻ Ulangi panduan</button>
    </div>
    {!open ? <div className="tour-summary">
      <p className="muted">{status === "completed" ? "Panduan menu ini sudah selesai." : status === "skipped" ? "Panduan dilewati. Kamu bisa membukanya kapan saja." : "Ikuti langkah singkat agar lebih mudah mulai menggunakan menu ini."}</p>
      <button className="btn" type="button" onClick={() => void persist("in_progress", 0)} disabled={busy}>{status === "completed" ? "Lihat lagi" : "Mulai panduan"}</button>
    </div> : <div className="tour-step">
      <div className="tour-progress"><span>Langkah {step + 1} dari {guide.steps.length}</span><span>{Math.round(((step + 1) / guide.steps.length) * 100)}%</span></div>
      <div className="tour-track"><span style={{ width: ((step + 1) / guide.steps.length) * 100 + "%" }} /></div>
      <h4>{current.title}</h4><p>{current.body}</p>
      <div className="tour-actions">
        <button className="btn secondary" type="button" onClick={() => void persist("skipped", step)} disabled={busy}>Skip</button>
        <button className="btn" type="button" onClick={() => step + 1 < guide.steps.length ? void persist("in_progress", step + 1) : void persist("completed", guide.steps.length)} disabled={busy}>
          {busy ? "Menyimpan..." : step + 1 < guide.steps.length ? "Next →" : "Selesai"}
        </button>
      </div>
    </div>}
    {error && <p className="tour-error" role="alert">{error}</p>}
  </section>;
}
