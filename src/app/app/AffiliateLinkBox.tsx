"use client";

import { useState } from "react";

type CheckResult={
  message:string;
  affiliateDetected:boolean;
  affiliateLink:string|null;
  marketplace:string;
  generated?:boolean;
  unverifiedShortLink?:boolean;
  originalUrl?:string;
  memberId?:string;
  createdAt?:string;
};

export function AffiliateLinkBox(){
  const [value,setValue]=useState("");
  const [message,setMessage]=useState("");
  const [result,setResult]=useState<CheckResult|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [copyMessage,setCopyMessage]=useState("");

  async function checkLink(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");setResult(null);setError(false);setCopyMessage("");
    try{
      const response=await fetch("/api/affiliate/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:value})});
      const data=await response.json();
      if(!response.ok||!data.ok)throw new Error(data.error||"Tautan belum dapat diproses.");
      const generatedUrl=typeof data.generated_url==="string"?data.generated_url:null;
      setResult({
        message:data.message,
        affiliateDetected:Boolean(data.affiliateDetected),
        affiliateLink:generatedUrl||(typeof data.affiliateLink==="string"?data.affiliateLink:null),
        marketplace:String(data.marketplace||"marketplace"),
        generated:Boolean(data.generated),
        unverifiedShortLink:Boolean(data.unverifiedShortLink),
        originalUrl:typeof data.original_url==="string"?data.original_url:undefined,
        memberId:typeof data.member_id==="string"?data.member_id:undefined,
        createdAt:typeof data.created_at==="string"?data.created_at:undefined
      });
      setMessage(data.message);
    }catch(e){setError(true);setMessage(e instanceof Error?e.message:"Tautan belum dapat diproses. Coba lagi.");}
    finally{setBusy(false);}
  }

  async function copyGeneratedLink(){
    if(!result?.affiliateLink)return;
    try{
      await navigator.clipboard.writeText(result.affiliateLink);
      setCopyMessage("Link berhasil disalin.");
    }catch{
      setCopyMessage("Gagal menyalin otomatis. Tekan lama URL lalu pilih Salin.");
    }
  }

  return <section className="affiliate-link-box" aria-label="Dukungan NatusERP melalui belanja marketplace">
    <p className="affiliate-link-support">Tempel link produk marketplace. Untuk Blibli, NatusERP otomatis menyiapkan link affiliate akun Erlan Maulana dan menyimpan riwayatnya ke organisasi aktif.</p>
    <form className="affiliate-link-form" onSubmit={checkLink}>
      <label className="affiliate-link-input-wrap">
        <span aria-hidden="true">🔗</span>
        <input type="url" inputMode="url" autoComplete="url" value={value}
          onChange={event=>{setValue(event.target.value);setMessage("");setResult(null);setCopyMessage("");}}
          placeholder="Tempel link produk marketplace di sini"
          aria-label="Tautan produk marketplace" required maxLength={4096}/>
      </label>
      <button className="affiliate-link-submit" type="submit" disabled={busy}>{busy?"Memproses…":"Buat / periksa link"}</button>
    </form>
    {message&&<p className={error?"affiliate-link-hint is-error":"affiliate-link-hint"} role="status">{message}</p>}
    {result?.affiliateLink&&<div className="affiliate-link-result">
      <p className="affiliate-link-result-label">{result.generated&&result.marketplace==="Blibli"?"Link affiliate Blibli siap disalin":result.generated?"Link affiliate siap dibagikan":result.unverifiedShortLink?"Link pendek siap dibuka · status tracking belum terverifikasi":`Produk siap dibuka di ${result.marketplace}`}</p>
      {result.generated&&result.marketplace==="Blibli"&&<div className="affiliate-link-copy-row">
        <input aria-label="Generated URL Blibli" value={result.affiliateLink} readOnly onFocus={event=>event.currentTarget.select()}/>
        <button type="button" className="affiliate-link-submit" onClick={copyGeneratedLink}>Salin link</button>
      </div>}
      {copyMessage&&<p className="affiliate-link-hint" role="status">{copyMessage}</p>}
      <a className="affiliate-link-buy" href={result.affiliateLink} target="_blank" rel="noopener noreferrer">
        {result.unverifiedShortLink?"Buka link marketplace":"Belanja sekarang"} <span aria-hidden="true">↗</span>
      </a>
      <p className="affiliate-link-disclosure">{result.affiliateDetected?"Jika transaksi memenuhi syarat program marketplace, komisi dapat tercatat ke akun affiliate yang terhubung.": "Untuk link pendek ini, pastikan lu menyalinnya dari menu Affiliate > Bagikan agar tracking berasal dari akun lu."} Komisi final tetap ditentukan marketplace.</p>
    </div>}
    <p className="affiliate-link-caption">Shopee · Blibli · Lazada · TikTok Shop · Tokopedia</p>
  </section>;
}
