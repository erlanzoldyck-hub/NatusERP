"use client";

import { useState } from "react";
import type { AffiliateProvider } from "@/lib/affiliate/config";
import { createAffiliateSmartLink } from "./actions";

type Props = { organizationId: string };
type Result = { url?: string };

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
  const [noticeError, setNoticeError] = useState(false);
  const [copied, setCopied] = useState(false);

  async function submit() {
    setBusy(true);
    setResult(null);
    setNotice("");
    setNoticeError(false);
    setCopied(false);
    try {
      const response = await createAffiliateSmartLink(organizationId, marketplace, destination.trim());
      if (response.ok) {
        setResult({ url: response.url });
        setNotice("Link dukungan berhasil disiapkan. Kamu bisa menyalin atau membukanya.");
      } else {
        setNotice(response.error);
        setNoticeError(true);
      }
    } catch {
      setNotice("Layanan Smart Link sedang belum tersedia. Coba lagi setelah layanan diaktifkan.");
      setNoticeError(true);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!result?.url) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
      setNotice("Link berhasil disalin.");
      setNoticeError(false);
    } catch {
      setNotice("Clipboard tidak tersedia. Tekan lama link untuk menyalin manual.");
      setNoticeError(true);
    }
  }

  return (
    <section className="panel settings-section support-workspace" aria-labelledby="support-workspace-title">
      <span className="eyebrow">DUKUNG NATUSERP</span>
      <h2 id="support-workspace-title">Bantu pengembangan aplikasi</h2>
      <p className="muted">Tempel link produk marketplace yang ingin kamu gunakan untuk mendukung pengembangan NatusERP.</p>
      <div className="form settings-form support-form">
        <label>Marketplace
          <select className="input" value={marketplace} onChange={event => { setMarketplace(event.target.value as AffiliateProvider); setResult(null); setNotice(""); setNoticeError(false); }}>
            {providers.map(provider => <option value={provider.value} key={provider.value}>{provider.label}</option>)}
          </select>
        </label>
        <label>Link produk
          <textarea className="input" rows={3} value={destination}
            onChange={event => { setDestination(event.target.value); setResult(null); setNotice(""); setNoticeError(false); }}
            placeholder="Tempel link produk di sini" maxLength={8192}/>
        </label>
        <button className="btn" type="button" onClick={submit} disabled={busy || !destination.trim()}>
          {busy ? "Mengajukan..." : "Ajukan"}
        </button>
      </div>
      {notice && <p className={noticeError ? "notice-error" : "notice-success"} role={noticeError ? "alert" : "status"}>{notice}</p>}
      {result?.url && <div className="panel" style={{ display: "grid", gap: 10 }}>
        <strong>Link dukungan siap</strong>
        <input className="input" readOnly value={result.url} aria-label="Link dukungan NatusERP"/>
        <div className="settings-choice-row">
          <button className="btn" type="button" onClick={copyLink}>{copied ? "Tersalin ✓" : "Salin link"}</button>
          <a className="btn secondary" href={result.url} target="_blank" rel="noopener noreferrer">Buka link ↗</a>
        </div>
      </div>}
      <p className="field-hint">Ini adalah jalur dukungan sukarela, bukan pendaftaran atau program affiliate member. Atribusi mengikuti ketentuan resmi marketplace.</p>
    </section>
  );
}
