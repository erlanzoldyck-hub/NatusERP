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

  async function checkLink(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");setResult(null);setError(false);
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

  return <section className="affiliate-link-box" aria-label="Dukungan NatusERP melalui marketplace">
    <p className="affiliate-link-support">Dukung NatusERP tanpa biaya tambahan. Tempel link produk Shopee, Blibli, atau Lazada (link pendek maupun panjang). NatusERP akan mengenali marketplace dan menyiapkan tracking akun NatusERP.</p>
    <form className="affiliate-link-form" onSubmit={checkLink}>
      <label className="affiliate-link-input-wrap">
        <span aria-hidden="true">🔗</span>
        <input type="url" inputMode="url" autoComplete="url" value={value}
          onChange={event=>{setValue(event.target.value);setMessage("");setResult(null);}}
          placeholder="Tempel link Shopee, Blibli, atau Lazada"
          aria-label="Tautan produk marketplace" required maxLength={4096}/>
      </label>
      <button className="affiliate-link-submit" type="submit" disabled={busy}>{busy?"Memproses…":"Buat link dukungan"}</button>
    </form>
    {message&&<p className={error?"affiliate-link-hint is-error":"affiliate-link-hint"} role="status">{message}</p>}
    {result?.affiliateLink&&<div className="affiliate-link-result">
      <a className="affiliate-link-buy" href={result.affiliateLink} target="_blank" rel="noopener noreferrer">
        {result.unverifiedShortLink?"Buka link marketplace":"Belanja sekarang"} <span aria-hidden="true">↗</span>
      </a>
      {result.generated
        ? <p className="affiliate-link-disclosure">Terima kasih sudah berbelanja melalui link dukungan NatusERP.</p>
        : <p className="affiliate-link-disclosure">Untuk link pendek ini, tracking affiliate belum dapat diverifikasi. Komisi final tetap ditentukan marketplace.</p>}
    </div>}
    <p className="affiliate-link-caption">Shopee · Blibli · Lazada</p>
  </section>;
}
