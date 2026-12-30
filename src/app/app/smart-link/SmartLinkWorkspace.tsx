"use client";

import { useState } from "react";
import type { AffiliateProvider } from "@/lib/affiliate/config";
import { createAffiliateSmartLink } from "./actions";

type Props = {
  organizationId: string;
  profiles: Record<AffiliateProvider, { affiliateId: string; status: string }>;
};
type Result = { marketplace: AffiliateProvider; url?: string; error?: string };

const providers: AffiliateProvider[] = ["shopee", "lazada", "blibli", "tiktok", "tokopedia"];
const labels: Record<AffiliateProvider, string> = {
  shopee: "Shopee", lazada: "Lazada", blibli: "Blibli", tiktok: "TikTok Shop", tokopedia: "Tokopedia"
};

export function SmartLinkWorkspace({ organizationId, profiles }: Props) {
  const [provider, setProvider] = useState<AffiliateProvider>("shopee");
  const [destinations, setDestinations] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  async function generate() {
    const urls = destinations.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    if (!urls.length) { setNotice("Tempel satu atau beberapa link affiliate resmi."); return; }
    if (urls.length > 20) { setNotice("Maksimal 20 link per batch agar mudah diperiksa."); return; }
    setBusy(true); setNotice(""); setCopied(false); setResults([]);
    const next: Result[] = [];
    for (const source of urls) {
      const result = await createAffiliateSmartLink(organizationId, provider, source);
      next.push(result.ok ? { marketplace: provider, url: result.url } : { marketplace: provider, error: result.error });
      setResults([...next]);
    }
    setBusy(false);
    const success = next.filter(item => item.url).length;
    setNotice(success === next.length
      ? (success === 1 ? "Smart Link berhasil dibuat." : success + " Smart Link berhasil dibuat.")
      : success + " berhasil · " + (next.length - success) + " gagal. Periksa pesan tiap tautan.");
  }

  async function copyAll() {
    const links = results.filter(item => item.url).map(item => item.url as string);
    if (!links.length) return;
    try { await navigator.clipboard.writeText(links.join("\n")); setCopied(true); setNotice("Semua Smart Link berhasil disalin."); }
    catch { setCopied(false); setNotice("Clipboard tidak tersedia. Tekan lama link untuk menyalin manual."); }
  }

  const profile = profiles[provider];
  return <div className="sales-workspace">
    <section className="panel settings-section">
      <span className="eyebrow">SMART LINK · CUANBALIK ROUTER</span>
      <h2>Buat Smart Link affiliate</h2>
      <p className="muted">Tempel link affiliate resmi yang sudah dibuat dari dashboard marketplace. NatusERP membungkus link dengan token unik, mencatat klik, lalu meneruskan pembeli ke tujuan asli tanpa mengubah parameter affiliate.</p>
      <div className="form settings-form">
        <label>Marketplace
          <select className="input" value={provider} onChange={event => { setProvider(event.target.value as AffiliateProvider); setResults([]); setNotice(""); }}>
            {providers.map(item => <option key={item} value={item}>{labels[item]}</option>)}
          </select>
        </label>
        <label>Link affiliate resmi · satu link per baris
          <textarea className="input" rows={4} value={destinations} onChange={event => { setDestinations(event.target.value); setResults([]); setNotice(""); }}
            placeholder={"https://...\nhttps://..."} maxLength={8192}/>
        </label>
        <div className="module-note">
          <strong>ID affiliate pemilik · {labels[provider]}</strong>
          <span>{profile.affiliateId} · tersimpan sebagai konfigurasi pemilik NatusERP</span>
        </div>
        <button className="btn" type="button" onClick={generate} disabled={busy || !destinations.trim()}>
          {busy ? "Membuat Smart Link..." : "Buat Smart Link"}
        </button>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {results.length > 0 && <div className="panel" style={{ marginTop: 14, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <strong>Hasil Smart Link</strong>
          <button className="btn secondary" type="button" onClick={copyAll} disabled={!results.some(item => item.url)}>{copied ? "Tersalin ✓" : "Salin semua"}</button>
        </div>
        {results.map((item, index) => <div key={index} style={{ borderTop: "1px solid var(--line)", paddingTop: 10, display: "grid", gap: 6 }}>
          <strong>{labels[item.marketplace]} · Link {index + 1}</strong>
          {item.url ? <><textarea className="input" rows={2} readOnly value={item.url} aria-label={"Smart Link " + (index + 1)}/><a className="btn secondary" href={item.url} target="_blank" rel="noopener noreferrer">Uji buka Smart Link ↗</a></> : <p className="notice-error" role="alert">{item.error}</p>}
        </div>)}
      </div>}
    </section>
    <section className="panel settings-section">
      <span className="eyebrow">AKUN AFFILIATE PEMILIK</span>
      <h2>Konfigurasi ID</h2>
      <div style={{ display: "grid", gap: 10 }}>
        {providers.map(item => <div key={item} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
          <div><strong>{labels[item]}</strong><div className="field-hint">{profiles[item].affiliateId}</div></div>
          <span className="member-status active">Dikonfigurasi</span>
        </div>)}
      </div>
      <p className="field-hint">NatusERP tidak membagi komisi kepada member workspace. Komisi tetap mengikuti akun affiliate pemilik yang terdaftar pada link resmi. Smart Link hanya mencatat klik dan meneruskan URL asli; ID tidak ditambahkan atau ditebak otomatis.</p>
      <p className="field-hint">Untuk menguji ID TikTok atau Tokopedia, tempel link yang dibuat dari fitur Affiliate resmi akun lu. Kalau ID tidak terlihat di URL karena platform memakai short link, keberhasilan atribusi harus dicek di dashboard affiliate setelah pengujian transaksi.</p>
    </section>
  </div>;
}
