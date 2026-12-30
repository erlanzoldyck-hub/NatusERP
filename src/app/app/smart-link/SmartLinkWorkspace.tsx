"use client";

import { useMemo, useState } from "react";
import { createAffiliateSmartLink, type SmartLinkMarketplace } from "./actions";
import { detectAffiliateMarketplace } from "@/lib/affiliate/smart-link.js";

type Props = { organizationId: string };
type Result = { url: string; marketplace: SmartLinkMarketplace };

const marketplaceNames: Record<SmartLinkMarketplace, string> = {
  shopee: "Shopee",
  lazada: "Lazada",
  blibli: "Blibli",
  tiktok: "TikTok Shop",
  tokopedia: "Tokopedia"
};

export function SmartLinkWorkspace({ organizationId }: Props) {
  const [destination, setDestination] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [copied, setCopied] = useState(false);
  const detected = useMemo(() => detectAffiliateMarketplace(destination), [destination]) as SmartLinkMarketplace | null;

  async function submit() {
    if (!detected) {
      setNotice("Marketplace belum dikenali. Pastikan kamu menyalin link produk dari Shopee, Blibli, Lazada, TikTok Shop, atau Tokopedia.");
      setNoticeError(true);
      return;
    }
    setBusy(true);
    setResult(null);
    setNotice("");
    setNoticeError(false);
    setCopied(false);
    try {
      const response = await createAffiliateSmartLink(organizationId, detected, destination.trim());
      if (response.ok) {
        setResult({ url: response.url, marketplace: detected });
        setNotice("Smart Link berhasil dibuat.");
        setDestination("");
      } else {
        setNotice(response.error);
        setNoticeError(true);
      }
    } catch {
      setNotice("Smart Link belum berhasil dibuat. Coba lagi sebentar.");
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
      setNotice("Smart Link berhasil disalin.");
      setNoticeError(false);
    } catch {
      setNotice("Clipboard tidak tersedia. Tekan lama link untuk menyalin manual.");
      setNoticeError(true);
    }
  }

  return (
    <section className="panel settings-section smart-link-workspace" aria-labelledby="smart-link-title">
      <span className="eyebrow">SMART LINK MARKETPLACE</span>
      <h2 id="smart-link-title">Buat link produk</h2>
      <p className="muted">Tempel link produk marketplace. NatusERP akan mengenali marketplace secara otomatis dan membuat link yang bisa dibagikan.</p>
      <div className="form settings-form smart-link-form">
        <label htmlFor="smart-link-destination">Link produk</label>
        <textarea id="smart-link-destination" className="input" rows={3} value={destination}
          onChange={event => { setDestination(event.target.value); setResult(null); setNotice(""); setNoticeError(false); }}
          placeholder="Tempel link produk Shopee, Blibli, Lazada, TikTok Shop, atau Tokopedia" maxLength={4096}/>
        {destination.trim() && <p className="field-hint" role="status">
          {detected ? "Marketplace terdeteksi: " + marketplaceNames[detected] : "Marketplace belum dikenali. Periksa kembali link produk."}
        </p>}
        <button className="btn" type="button" onClick={submit} disabled={busy || !destination.trim()}>
          {busy ? "Membuat link..." : "Buat Smart Link"}
        </button>
      </div>
      {notice && <p className={noticeError ? "notice-error" : "notice-success"} role={noticeError ? "alert" : "status"}>{notice}</p>}
      {result && <div className="smart-link-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setResult(null); }}>
        <section className="smart-link-dialog" role="dialog" aria-modal="true" aria-labelledby="smart-link-dialog-title">
          <button className="smart-link-dialog-close" type="button" aria-label="Tutup" onClick={() => setResult(null)}>×</button>
          <span className="eyebrow">LINK SIAP DIGUNAKAN</span>
          <h3 id="smart-link-dialog-title">Lanjut belanja di {marketplaceNames[result.marketplace]}</h3>
          <p className="muted">Link produk sudah disiapkan. Saat dibuka, NatusERP mencatat klik lalu meneruskan kamu ke tautan produk asli.</p>
          <input className="input" readOnly value={result.url} aria-label="Smart Link yang dibuat"/>
          <a className="btn smart-link-buy-button" href={result.url} target="_blank" rel="noopener noreferrer">Belanja Sekarang ↗</a>
          <button className="btn secondary" type="button" onClick={copyLink}>{copied ? "Link tersalin ✓" : "Salin Smart Link"}</button>
          <p className="field-hint">Pelacakan hanya menghitung klik link, bukan pembelian atau komisi marketplace. Tidak ada sistem cashback.</p>
        </section>
      </div>}
    </section>
  );
}
