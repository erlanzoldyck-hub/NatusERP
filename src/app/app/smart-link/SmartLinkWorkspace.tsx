"use client";

import { useState } from "react";
import type { AffiliateProvider } from "@/lib/affiliate/config";
import { createAffiliateSmartLink } from "./actions";

type Props = {
  organizationId: string;
  profiles: Record<AffiliateProvider, { affiliateId: string; status: string }>;
};
type Result = { marketplace: AffiliateProvider; url?: string; error?: string };

const providers: { value: AffiliateProvider; label: string }[] = [
  { value: "shopee", label: "Shopee" },
  { value: "blibli", label: "Blibli" },
  { value: "lazada", label: "Lazada" },
  { value: "tiktok", label: "TikTok Shop" },
  { value: "tokopedia", label: "Tokopedia" }
];

export function SmartLinkWorkspace({ organizationId }: Props) {
  const [marketplace, setMarketplace] = useState<AffiliateProvider>("shopee");
  const [destination, setDestination] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  async function submit() {
    setBusy(true);
    setResult(null);
    setNotice("");
    setCopied(false);
    const response = await createAffiliateSmartLink(organizationId, marketplace, destination.trim());
    if (response.ok) {
      setResult({ marketplace, url: response.url });
      setNotice("Link dukungan berhasil disiapkan. Kamu bisa menyalin atau membukanya.");
    } else {
      setResult({ marketplace, error: response.error });
      setNotice(response.error);
    }
    setBusy(false);
  }

  async function copyLink() {
    if (!result?.url) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
      setNotice("Link berhasil disalin.");
    } catch {
      setNotice("Clipboard tidak tersedia. Tekan lama link untuk menyalin manual.");
    }
  }

  return (
    <div className="support-link-workspace">
      <section className="panel support-link-card">
        <span className="eyebrow">DUKUNG NATUSERP</span>
        <h2>Bantu pengembangan aplikasi</h2>
        <p className="muted">Kalau kamu ingin mendukung pengembangan dan pemeliharaan NatusERP, tempel link produk dari marketplace pilihanmu. Link akan diproses melalui jalur dukungan yang tersedia.</p>
        <div className="support-link-form">
          <label className="support-marketplace-field">Marketplace
            <select className="input" value={marketplace} onChange={event => { setMarketplace(event.target.value as AffiliateProvider); setResult(null); setNotice(""); }}>
              {providers.map(provider => <option value={provider.value} key={provider.value}>{provider.label}</option>)}
            </select>
          </label>
          <label className="support-url-field">Link produk
            <textarea className="input" rows={3} value={destination}
              onChange={event => { setDestination(event.target.value); setResult(null); setNotice(""); }}
              placeholder="Tempel link produk di sini" maxLength={8192}/>
          </label>
          <button className="btn support-submit" type="button" onClick={submit} disabled={busy || !destination.trim()}>
            {busy ? "Mengajukan..." : "Ajukan"}
          </button>
        </div>
        {notice && <p className="support-link-notice" role="status">{notice}</p>}
        {result?.url && <div className="support-link-result">
          <strong>Link dukungan siap</strong>
          <input className="input" readOnly value={result.url} aria-label="Link dukungan NatusERP"/>
          <div className="support-link-actions">
            <button className="btn" type="button" onClick={copyLink}>{copied ? "Tersalin ✓" : "Salin link"}</button>
            <a className="btn secondary" href={result.url} target="_blank" rel="noopener noreferrer">Buka link ↗</a>
          </div>
        </div>}
        {result?.error && <p className="notice-error" role="alert">{result.error}</p>}
      </section>
      <p className="support-link-disclaimer">Fitur ini adalah jalur dukungan sukarela untuk pengembangan NatusERP, bukan pendaftaran atau program affiliate member. Atribusi dan komisi tetap mengikuti ketentuan resmi marketplace.</p>
    </div>
  );
}
