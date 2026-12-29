"use client";

import { useState } from "react";
import type { AffiliateProvider } from "@/lib/affiliate/config";
import { buildSmartLink } from "@/lib/affiliate/smart-link.js";
import type { SmartLinkResult } from "@/lib/affiliate/smart-link.js";

type Props = {
  profiles: Record<AffiliateProvider, { affiliateId: string; status: string }>;
};

const providers: AffiliateProvider[] = ["shopee", "lazada", "blibli", "tiktok", "tokopedia"];
const labels: Record<AffiliateProvider, string> = {
  shopee: "Shopee", lazada: "Lazada", blibli: "Blibli", tiktok: "TikTok Shop", tokopedia: "Tokopedia"
};
const statusText: Record<string, string> = {
  link_format_verified: "Format link terverifikasi",
  official_generator_required: "Perlu generator resmi Lazada",
  official_link_required: "Perlu link affiliate dari Blibli",
  creator_authorization_required: "Perlu otorisasi Creator/API",
  format_verification_required: "Format link perlu diverifikasi"
};

export function SmartLinkWorkspace({ profiles }: Props) {
  const [provider, setProvider] = useState<AffiliateProvider>("shopee");
  const [destination, setDestination] = useState("");
  const [result, setResult] = useState<SmartLinkResult | null>(null);
  const [confirmedOfficial, setConfirmedOfficial] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const profile = profiles[provider];

  function generate() {
    setError(""); setCopied(false); setConfirmedOfficial(false);
    let clickId = "";
    const cryptoApi = typeof window !== "undefined"
      ? window.crypto as unknown as { randomUUID?: () => string; getRandomValues?: (array: Uint8Array) => Uint8Array }
      : undefined;
    if (cryptoApi?.randomUUID) clickId = cryptoApi.randomUUID().replace(/-/g, "").slice(0, 20);
    else if (cryptoApi?.getRandomValues) {
      const bytes = new Uint8Array(10);
      cryptoApi.getRandomValues(bytes);
      clickId = Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
    }
    setResult(buildSmartLink(destination, clickId, profile.affiliateId));
  }

  function useOfficialLink() {
    if (!confirmedOfficial || !result || result.status !== "official_required") return;
    setResult({
      status: "already_affiliate",
      platform: provider,
      url: destination.trim(),
      message: "Link yang kamu tandai sebagai link affiliate resmi dipertahankan apa adanya. NatusERP tidak mengubah parameter atribusi."
    });
  }

  async function copyResult() {
    if (!result || !("url" in result)) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true); setError("");
    } catch {
      setCopied(false);
      setError("Browser menolak akses salin otomatis. Tekan lama link lalu salin manual.");
    }
  }

  return <div className="sales-workspace">
    <section className="panel settings-section">
      <span className="eyebrow">SMART LINK</span>
      <h2>Buat link affiliate</h2>
      <p className="muted">Tempel link produk, pilih marketplace, lalu siapkan link yang bisa dibagikan. Generator otomatis hanya digunakan untuk format yang sudah diverifikasi.</p>
      <div className="form settings-form">
        <label>Marketplace
          <select className="input" value={provider} onChange={event=>{setProvider(event.target.value as AffiliateProvider);setResult(null);setError("");setCopied(false);setConfirmedOfficial(false);}}>
            {providers.map(item=><option key={item} value={item}>{labels[item]}</option>)}
          </select>
        </label>
        <label>Link produk atau link affiliate resmi
          <input className="input" type="url" inputMode="url" autoComplete="url" placeholder="https://..." value={destination} onChange={event=>{setDestination(event.target.value);setResult(null);setError("");setCopied(false);setConfirmedOfficial(false);}} maxLength={2048}/>
        </label>
        <div className="module-note"><strong>Status {labels[provider]}</strong><span>{statusText[profile.status] || "Belum siap"}</span></div>
        <button className="btn" type="button" onClick={generate} disabled={!destination.trim()}>Buat Smart Link</button>
      </div>
      {error && <p className="notice-error" role="alert">{error}</p>}
      {result && <div className="panel" style={{marginTop:14,display:"grid",gap:10}}>
        <strong>{result.status === "generated" ? "Smart Link siap disalin" : result.status === "already_affiliate" ? "Link siap digunakan" : result.status === "official_required" ? "Perlu link affiliate resmi" : "Link belum dapat dibuat"}</strong>
        <p className={result.status === "generated" || result.status === "already_affiliate" ? "notice-success" : "notice-error"}>{result.message}</p>
        {result.status === "official_required" && <>
          <label className="muted" style={{display:"flex",gap:8,alignItems:"flex-start"}}>
            <input type="checkbox" checked={confirmedOfficial} onChange={event=>setConfirmedOfficial(event.target.checked)}/>
            Saya sudah membuat dan menyalin link dari fitur Affiliate resmi marketplace.
          </label>
          <button className="btn secondary" type="button" disabled={!confirmedOfficial} onClick={useOfficialLink}>Gunakan link resmi apa adanya</button>
        </>}
        {"url" in result && <>
          <textarea className="input" rows={4} readOnly value={result.url} aria-label="Hasil smart link"/>
          <button className="btn secondary" type="button" onClick={copyResult}>{copied ? "Tersalin ✓" : "Salin link"}</button>
        </>}
      </div>}
    </section>
    <section className="panel settings-section">
      <span className="eyebrow">AKUN AFFILIATE</span>
      <h2>Marketplace terdaftar</h2>
      <div style={{display:"grid",gap:10}}>
        {providers.map(item=><div key={item} style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",borderBottom:"1px solid var(--line)",paddingBottom:10}}>
          <div><strong>{labels[item]}</strong><div className="field-hint">ID tersimpan ·••••{profiles[item].affiliateId.slice(-4)}</div></div>
          <span className={"member-status "+(item==="shopee"?"active":"pending")}>{item==="shopee"?"Siap diuji":"Fondasi"}</span>
        </div>)}
      </div>
      <p className="field-hint">ID affiliate tidak ditampilkan penuh. Untuk marketplace selain Shopee, link harus dibuat dari fitur resmi platform agar komisi tidak salah atribusi.</p>
    </section>
  </div>;
}
