"use client";

import { useState } from "react";
import { buildSmartLink } from "@/lib/affiliate/smart-link.js";

export function SmartLinkWorkspace() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<any>(null);
  const [confirmedOfficial, setConfirmedOfficial] = useState(false);
  const [copied, setCopied] = useState(false);

  function generate() {
    setCopied(false);
    setConfirmedOfficial(false);
    const clickId = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 20)
      : "";
    setResult(buildSmartLink(input, clickId));
  }

  async function copyLink() {
    if (!result?.url) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  function useOfficialLink() {
    if (!confirmedOfficial || !result || result.status !== "official_required") return;
    setResult({ ...result, status: "already_affiliate", url: input.trim(), message: "Link resmi dipertahankan apa adanya. NatusERP tidak mengubah parameter atribusi." });
  }

  return <section className="panel form" style={{maxWidth:"none"}}>
    <div>
      <span className="eyebrow">SMART LINK</span>
      <h2 style={{marginTop:6}}>Buat link affiliate</h2>
      <p className="muted">Tempel link produk. NatusERP mengenali marketplace dan hanya menambahkan parameter yang formatnya sudah terverifikasi.</p>
    </div>
    <label className="muted" htmlFor="smart-link-url">Link produk marketplace</label>
    <textarea id="smart-link-url" className="input" rows={3} maxLength={2048} value={input} onChange={(event)=>{setInput(event.target.value);setResult(null);setCopied(false);setConfirmedOfficial(false);}} placeholder="https://shopee.co.id/..."/>
    <button className="btn" type="button" onClick={generate} disabled={!input.trim()}>Buat Smart Link</button>
    {result && <div className="panel" style={{display:"grid",gap:10}}>
      <strong>{result.status === "generated" ? "Smart Link siap disalin" : result.status === "already_affiliate" ? "Link affiliate dikenali" : result.status === "official_required" ? "Perlu link affiliate resmi" : "Belum bisa dibuat"}</strong>
      <p className={result.status === "generated" || result.status === "already_affiliate" ? "notice-success" : "notice-error"}>{result.message}</p>
      {result.status === "official_required" && <>
        <label className="muted" style={{display:"flex",gap:8,alignItems:"flex-start"}}>
          <input type="checkbox" checked={confirmedOfficial} onChange={(event)=>setConfirmedOfficial(event.target.checked)}/>
          Saya sudah membuat dan menyalin link dari fitur Affiliate resmi marketplace.
        </label>
        <button className="btn secondary" type="button" disabled={!confirmedOfficial} onClick={useOfficialLink}>Gunakan link resmi apa adanya</button>
      </>}
      {result.url && <>
        <textarea className="input" rows={4} readOnly value={result.url} aria-label="Hasil smart link"/>
        <button className="btn" type="button" onClick={copyLink}>{copied ? "Tersalin ✓" : "Salin link"}</button>
      </>}
    </div>}
    <div className="module-note"><strong>Catatan atribusi</strong><span>Shopee dapat dibuat otomatis menggunakan Affiliate ID 11393331057. Untuk Lazada, Blibli, TikTok Shop, dan Tokopedia, gunakan link hasil generator resmi; ID akun yang diberikan belum membuktikan bahwa parameter URL manual didukung.</span></div>
  </section>;
}
