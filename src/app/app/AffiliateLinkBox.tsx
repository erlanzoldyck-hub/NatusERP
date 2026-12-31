"use client";

import { useState } from "react";

type CheckResult={message:string;affiliateDetected:boolean;affiliateLink:string|null;marketplace:string};

export function AffiliateLinkBox(){
  const [value,setValue]=useState("");
  const [message,setMessage]=useState("");
  const [result,setResult]=useState<CheckResult|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  async function checkLink(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");setResult(null);setError(false);
    try{
      const response=await fetch("/api/affiliate/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:value})});
      const data=await response.json();
      if(!response.ok||!data.ok)throw new Error(data.error||"Tautan belum dapat diperiksa.");
      setResult({message:data.message,affiliateDetected:Boolean(data.affiliateDetected),affiliateLink:typeof data.affiliateLink==="string"?data.affiliateLink:null,marketplace:String(data.marketplace||"marketplace")});
      setMessage(data.message);
    }catch(e){setError(true);setMessage(e instanceof Error?e.message:"Tautan belum dapat diperiksa. Coba lagi.");}
    finally{setBusy(false);}
  }
  return <section className="affiliate-link-box" aria-label="Dukungan NatusERP melalui belanja marketplace">
    <p className="affiliate-link-support">Belanja lewat NatusERP sebagai bentuk dukungan untuk kami. Kamu tetap berbelanja di marketplace pilihanmu, dengan harga dan proses checkout dari marketplace tersebut.</p>
    <form className="affiliate-link-form" onSubmit={checkLink}>
      <label className="affiliate-link-input-wrap">
        <span aria-hidden="true">🔗</span>
        <input type="url" inputMode="url" autoComplete="url" value={value}
          onChange={event=>{setValue(event.target.value);setMessage("");setResult(null);}}
          placeholder="Tempel link produk marketplace di sini"
          aria-label="Tautan produk marketplace" required maxLength={2048}/>
      </label>
      <button className="affiliate-link-submit" type="submit" disabled={busy}>{busy?"Memeriksa…":"Periksa link"}</button>
    </form>
    {message&&<p className={error?"affiliate-link-hint is-error":"affiliate-link-hint"} role="status">{message}</p>}
    {result?.affiliateDetected&&result.affiliateLink&&<div className="affiliate-link-result">
      <p className="affiliate-link-result-label">Produk siap dibuka di {result.marketplace}</p>
      <a className="affiliate-link-buy" href={result.affiliateLink} target="_blank" rel="noopener noreferrer">
        Belanja sekarang <span aria-hidden="true">↗</span>
      </a>
      <p className="affiliate-link-disclosure">Terima kasih sudah mendukung NatusERP. Jika transaksi memenuhi ketentuan program affiliate marketplace, NatusERP dapat menerima komisi tanpa biaya tambahan untukmu.</p>
    </div>}
    <p className="affiliate-link-caption">Shopee · Blibli · Lazada · TikTok Shop · Tokopedia</p>
  </section>;
}
