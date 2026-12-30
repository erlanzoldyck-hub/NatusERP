"use client";

import { useState } from "react";
import type { AffiliateProvider } from "@/lib/affiliate/config";
import { detectAffiliateMarketplace } from "@/lib/affiliate/smart-link.js";
import { createAffiliateSmartLink } from "./actions";

type Props = {
  organizationId: string;
  profiles: Record<AffiliateProvider, { affiliateId: string; status: string }>;
};
type Result = { marketplace: AffiliateProvider; url?: string; source?: string; error?: string };
const providers: AffiliateProvider[] = ["shopee", "lazada", "blibli", "tiktok", "tokopedia"];
const labels: Record<AffiliateProvider, string> = {
  shopee: "Shopee", lazada: "Lazada", blibli: "Blibli", tiktok: "TikTok Shop", tokopedia: "Tokopedia"
};

export function SmartLinkWorkspace({ organizationId, profiles }: Props) {
  const [destinations, setDestinations] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState<Result | null>(null);

  async function generate() {
    const urls = destinations.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
    if (!urls.length) { setNotice("Tempel link produk TikTok Shop atau marketplace."); return; }
    if (urls.length > 20) { setNotice("Maksimal 20 link per batch."); return; }
    setBusy(true); setNotice(""); setCopied(false); setResults([]); setSelected(null);
    const next: Result[] = [];
    for (const source of urls) {
      const marketplace = detectAffiliateMarketplace(source) as AffiliateProvider | null;
      if (!marketplace) {
        next.push({ marketplace: "tokopedia", source, error: "Domain belum dikenali. Pastikan link HTTPS berasal dari marketplace yang didukung." });
        setResults([...next]);
        continue;
      }
      const result = await createAffiliateSmartLink(organizationId, marketplace, source);
      next.push(result.ok
        ? { marketplace, source, url: result.url }
        : { marketplace, source, error: result.error });
      setResults([...next]);
    }
    setBusy(false);
    const success = next.filter(item => item.url).length;
    setNotice(success ? success + " link siap diuji. Tekan Belanja Sekarang untuk membuka produk." : "Belum ada link yang berhasil diproses. Periksa pesan tiap tautan.");
    const first = next.find(item => item.url);
    if (first) setSelected(first);
  }

  async function copyAll() {
    const links = results.filter(item => item.url).map(item => item.url as string);
    if (!links.length) return;
    try { await navigator.clipboard.writeText(links.join("\n")); setCopied(true); setNotice("Semua Smart Link berhasil disalin."); }
    catch { setCopied(false); setNotice("Clipboard tidak tersedia. Tekan lama link untuk menyalin manual."); }
  }

  return <div className="sales-workspace">
    <section className="panel settings-section">
      <span className="eyebrow">NATUSERP · SMART LINK ROUTER</span>
      <h2>Tempel link produk</h2>
      <p className="muted">Tempel link pendek atau link lengkap. Marketplace dikenali otomatis, URL asli dipertahankan, dan NatusERP membuat tag klik internal.</p>
      <div className="form settings-form">
        <label>Link produk · satu link per baris
          <textarea className="input" rows={5} value={destinations}
            onChange={event => { setDestinations(event.target.value); setResults([]); setSelected(null); setNotice(""); }}
            placeholder={"https://vt.tokopedia.com/t/...\nhttps://tk.tokopedia.com/..."} maxLength={8192}/>
        </label>
        <div className="module-note">
          <strong>Identitas Rakit Labs yang ditemukan pada contoh TikTok Shop</strong>
          <span>7719901176270963732 · NatusERP tidak mengubah parameter bertanda tangan.</span>
        </div>
        <button className="btn" type="button" onClick={generate} disabled={busy || !destinations.trim()}>
          {busy ? "Memproses link..." : "Proses Link"}
        </button>
      </div>
      {notice && <p className="notice" role="status">{notice}</p>}
      {results.length > 0 && <div className="panel" style={{ marginTop: 14, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <strong>Hasil pemrosesan</strong>
          <button className="btn secondary" type="button" onClick={copyAll} disabled={!results.some(item => item.url)}>{copied ? "Tersalin ✓" : "Salin semua"}</button>
        </div>
        {results.map((item, index) => <div key={index} style={{ borderTop: "1px solid var(--line)", paddingTop: 10, display: "grid", gap: 6 }}>
          <strong>{labels[item.marketplace]} · Link {index + 1}</strong>
          {item.url ? <>
            <textarea className="input" rows={2} readOnly value={item.url} aria-label={"Smart Link " + (index + 1)}/>
            <button className="btn secondary" type="button" onClick={() => setSelected(item)}>Lihat popup belanja</button>
          </> : <p className="notice-error" role="alert">{item.error}</p>}
        </div>)}
      </div>}
    </section>
    <section className="panel settings-section">
      <span className="eyebrow">KONFIGURASI AFFILIATE PEMILIK</span>
      <h2>ID marketplace</h2>
      <div style={{ display: "grid", gap: 10 }}>
        {providers.map(item => <div key={item} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
          <div><strong>{labels[item]}</strong><div className="field-hint">{profiles[item].affiliateId}</div></div>
          <span className="member-status active">{profiles[item].status || "Dikonfigurasi"}</span>
        </div>)}
      </div>
      <p className="field-hint">Tag internal NatusERP mencatat klik. Atribusi komisi tetap bergantung pada link affiliate resmi dan aturan marketplace. ID Rakit Labs yang terlihat di URL TikTok Shop dipertahankan, bukan disuntikkan ke parameter bertanda tangan.</p>
    </section>
    {selected?.url && <div role="dialog" aria-modal="true" aria-labelledby="smart-link-confirm-title"
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.58)", display: "grid", placeItems: "center", padding: 20 }}>
      <section className="panel" style={{ width: "min(100%, 420px)", padding: 22, display: "grid", gap: 12 }}>
        <span className="eyebrow">NATUSERP SMART LINK</span>
        <h2 id="smart-link-confirm-title" style={{ margin: 0 }}>Produk siap dibuka</h2>
        <p className="muted" style={{ margin: 0 }}>Marketplace: {labels[selected.marketplace]}. Link akan diteruskan ke tujuan asli yang kamu salin.</p>
        <a className="btn" href={selected.url} target="_blank" rel="noopener noreferrer">Belanja Sekarang ↗</a>
        <button className="btn secondary" type="button" onClick={() => setSelected(null)}>Tutup</button>
      </section>
    </div>}
  </div>;
}
