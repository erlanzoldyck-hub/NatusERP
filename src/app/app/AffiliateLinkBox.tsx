"use client";

import { useState } from "react";

type CheckResult={message:string;affiliateDetected:boolean;affiliateLink:string|null};

export function AffiliateLinkBox(){
  const [value,setValue]=useState("");
  const [message,setMessage]=useState("");
  const [result,setResult]=useState<CheckResult|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [copied,setCopied]=useState(false);
  async function checkLink(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");setResult(null);setError(false);setCopied(false);
    try{
      const response=await fetch("/api/affiliate/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:value})});
      const data=await response.json();
      if(!response.ok||!data.ok)throw new Error(data.error||"Tautan belum dapat diperiksa.");
      setResult({message:data.message,affiliateDetected:Boolean(data.affiliateDetected),affiliateLink:typeof data.affiliateLink==="string"?data.affiliateLink:null});
      setMessage(data.message);
    }catch(e){setError(true);setMessage(e instanceof Error?e.message:"Tautan belum dapat diperiksa. Coba lagi.");}
    finally{setBusy(false);}
  }
  async function copyLink(){
    if(!result?.affiliateLink)return;
    try{await navigator.clipboard.writeText(result.affiliateLink);setCopied(true);}
    catch{setError(true);setMessage("Gagal menyalin otomatis. Tekan lama tautan untuk menyalin.");}
  }
  return <section className="affiliate-link-box" aria-label="Pemeriksa tautan marketplace">
    <form className="affiliate-link-form" onSubmit={checkLink}>
      <label className="affiliate-link-input-wrap">
        <span aria-hidden="true">🔗</span>
        <input type="url" inputMode="url" autoComplete="url" value={value}
          onChange={event=>{setValue(event.target.value);setMessage("");setResult(null);setCopied(false);}}
          placeholder="Tempel link produk marketplace di sini"
          aria-label="Tautan produk marketplace" required maxLength={2048}/>
      </label>
      <button className="affiliate-link-submit" type="submit" disabled={busy}>{busy?"Memeriksa…":"Periksa link"}</button>
    </form>
    {message&&<p className={error?"affiliate-link-hint is-error":"affiliate-link-hint"} role="status">{message}</p>}
    {result?.affiliateLink&&<div className="affiliate-link-result">
      <a href={result.affiliateLink} target="_blank" rel="noopener noreferrer">{result.affiliateLink}</a>
      <button type="button" className="affiliate-link-submit" onClick={copyLink}>{copied?"Tersalin":"Salin link"}</button>
    </div>}
    <p className="affiliate-link-caption">Shopee · Blibli · Lazada · TikTok Shop · Tokopedia</p>
  </section>;
}
