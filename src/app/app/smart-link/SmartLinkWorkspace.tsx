"use client";

import { useState } from "react";
import { validateAffiliateDestination } from "@/lib/affiliate/smart-link.js";

export function SmartLinkWorkspace() {
  const [destination, setDestination] = useState("");
  const [readyUrl, setReadyUrl] = useState("");
  const [error, setError] = useState("");

  function generate() {
    const result = validateAffiliateDestination(destination, "shopee");
    if (!result.ok) {
      setReadyUrl("");
      setError(result.message || "Tautan Shopee belum valid. Periksa kembali link dari FixKembalian.");
      return;
    }
    setError("");
    setReadyUrl(result.url);
  }

  function closeDialog() {
    setReadyUrl("");
  }

  return (
    <section className="panel settings-section support-workspace" aria-labelledby="support-title">
      <span className="eyebrow">DUKUNG PENGEMBANGAN</span>
      <h2 id="support-title">Dukung NatusERP</h2>
      <p className="muted">Tempel link affiliate Shopee yang sudah kamu buat melalui FixKembalian. Jika kamu berbelanja lewat link ini, komisi affiliate membantu mendukung pengembangan NatusERP. Terima kasih atas dukunganmu!</p>
      <div className="support-link-form">
        <label className="sr-only" htmlFor="support-shopee-url">Link affiliate Shopee</label>
        <input
          id="support-shopee-url"
          className="input"
          type="url"
          inputMode="url"
          autoComplete="url"
          maxLength={4096}
          value={destination}
          onChange={event => { setDestination(event.target.value); setError(""); setReadyUrl(""); }}
          onKeyDown={event => { if (event.key === "Enter") generate(); }}
          placeholder="Tempel link affiliate Shopee dari FixKembalian"
          aria-describedby={error ? "support-link-error" : undefined}
        />
        <button className="btn support-generate-button" type="button" onClick={generate} disabled={!destination.trim()}>
          Generate
        </button>
      </div>
      {error && <p id="support-link-error" className="notice-error" role="alert">{error}</p>}
      {readyUrl && (
        <div className="support-dialog-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeDialog(); }}>
          <section className="support-dialog" role="dialog" aria-modal="true" aria-labelledby="support-dialog-title">
            <button className="support-dialog-close" type="button" aria-label="Tutup" onClick={closeDialog}>×</button>
            <div className="support-dialog-icon" aria-hidden="true">💚</div>
            <span className="eyebrow">DUKUNG NATUSERP</span>
            <h3 id="support-dialog-title">Terima kasih sudah mendukung NatusERP!</h3>
            <p>Belanja kebutuhanmu melalui Shopee. Komisi affiliate dari transaksi yang memenuhi ketentuan Shopee akan membantu kami mengembangkan dan merawat NatusERP.</p>
            <a className="btn support-buy-button" href={readyUrl} target="_blank" rel="noopener noreferrer">BELANJA SEKARANG ↗</a>
            <p className="support-dialog-thanks">Dukunganmu berarti bagi kami. Terima kasih! 🙏</p>
          </section>
        </div>
      )}
    </section>
  );
}
