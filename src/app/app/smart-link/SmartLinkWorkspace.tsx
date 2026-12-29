"use client";

import { useMemo, useState } from "react";
import type { AffiliateProvider } from "@/lib/affiliate/config";

type Props = {
  profiles: Record<AffiliateProvider, { affiliateId: string; status: string }>;
};

const providers: AffiliateProvider[] = ["shopee", "lazada", "blibli", "tiktok", "tokopedia"];
const labels: Record<AffiliateProvider, string> = {
  shopee: "Shopee",
  lazada: "Lazada",
  blibli: "Blibli",
  tiktok: "TikTok Shop",
  tokopedia: "Tokopedia"
};
const statusText: Record<string, string> = {
  link_format_verified: "Format link tersedia",
  official_generator_required: "Perlu generator resmi Lazada",
  official_link_required: "Perlu link affiliate dari Blibli",
  creator_authorization_required: "Perlu otorisasi Creator/API",
  format_verification_required: "Format link perlu diverifikasi"
};

function validProductUrl(value: string, provider: AffiliateProvider) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") return false;
    const hosts: Record<AffiliateProvider, string[]> = {
      shopee: ["shopee.co.id", "www.shopee.co.id"],
      lazada: ["lazada.co.id", "www.lazada.co.id"],
      blibli: ["blibli.com", "www.blibli.com"],
      tiktok: ["shop.tiktok.com", "www.tiktok.com", "vt.tiktok.com"],
      tokopedia: ["tokopedia.com", "www.tokopedia.com"]
    };
    return hosts[provider].includes(url.hostname.toLowerCase());
  } catch { return false; }
}

export function SmartLinkWorkspace({ profiles }: Props) {
  const [provider, setProvider] = useState<AffiliateProvider>("shopee");
  const [destination, setDestination] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const canGenerate = provider === "shopee";
  const profile = profiles[provider];
  const hostHint = useMemo(() => ({
    shopee: "shopee.co.id",
    lazada: "lazada.co.id",
    blibli: "blibli.com",
    tiktok: "shop.tiktok.com atau tiktok.com",
    tokopedia: "tokopedia.com"
  }[provider]), [provider]);

  function generate() {
    setError(""); setResult(""); setCopied(false);
    if (!validProductUrl(destination, provider)) {
      setError("URL harus berupa HTTPS dan berasal dari domain resmi " + hostHint + ".");
      return;
    }
    if (provider !== "shopee") {
      setError("Generator otomatis marketplace ini belum diaktifkan. Gunakan link affiliate resmi dari dashboard marketplace; integrasi akan ditambahkan setelah format/API dan otorisasi diverifikasi.");
      return;
    }
    const encoded = encodeURIComponent(new URL(destination.trim()).toString());
    const affiliateUrl = "https://s.shopee.co.id/an_redir?origin_link=" + encoded + "?&affiliate_id=" + encodeURIComponent(profile.affiliateId);
    setResult(affiliateUrl);
  }

  async function copyResult() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result);
      setCopied(true);
    } catch {
      setError("Browser menolak akses salin otomatis. Tekan lama link lalu salin manual.");
    }
  }

  return <div className="sales-workspace">
    <section className="panel settings-section">
      <span className="eyebrow">SMART LINK</span>
      <h2>Buat link affiliate</h2>
      <p className="muted">Tempel link produk, pilih marketplace, lalu buat link yang siap dibagikan. Generator aktif bertahap sesuai format resmi tiap platform.</p>
      <div className="form settings-form">
        <label>Marketplace
          <select className="input" value={provider} onChange={e=>{setProvider(e.target.value as AffiliateProvider);setResult("");setError("");setCopied(false);}}>
            {providers.map(item=><option key={item} value={item}>{labels[item]}</option>)}
          </select>
        </label>
        <label>Link produk
          <input className="input" type="url" inputMode="url" autoComplete="url" placeholder={"https://" + hostHint + "/..."} value={destination} onChange={e=>{setDestination(e.target.value);setResult("");setError("");}} maxLength={2048}/>
        </label>
        <div className="module-note"><strong>Status {labels[provider]}</strong><span>{statusText[profile.status] || "Belum siap"}</span></div>
        <button className="btn" type="button" onClick={generate} disabled={!destination.trim()}>Buat Smart Link</button>
      </div>
      {error&&<p className="notice-error" role="alert">{error}</p>}
      {result&&<div className="panel" style={{marginTop:14}}>
        <strong>Link affiliate Shopee</strong>
        <p className="muted" style={{overflowWrap:"anywhere"}}>{result}</p>
        <button className="btn secondary" type="button" onClick={copyResult}>{copied?"Tersalin":"Salin link"}</button>
        <p className="field-hint">Link memakai ID affiliate yang dikonfigurasi. Komisi tetap mengikuti kelayakan produk dan validasi Shopee.</p>
      </div>}
    </section>
    <section className="panel settings-section">
      <span className="eyebrow">AKUN AFFILIATE</span>
      <h2>Marketplace terdaftar</h2>
      <div style={{display:"grid",gap:10}}>
        {providers.map(item=><div key={item} style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",borderBottom:"1px solid var(--line)",paddingBottom:10}}>
          <div><strong>{labels[item]}</strong><div className="field-hint">ID tersimpan ·••••{profiles[item].affiliateId.slice(-4)}</div></div>
          <span className={"member-status "+(item==="shopee"?"active":"pending")}>{item==="shopee"?"Siap uji":"Fondasi"}</span>
        </div>)}
      </div>
      <p className="field-hint">ID affiliate tidak ditampilkan penuh. ID hanya dipakai untuk membangun link di sisi aplikasi.</p>
    </section>
  </div>;
}
