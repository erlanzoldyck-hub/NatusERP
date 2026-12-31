"use client";

import { useState } from "react";

export function AffiliateLinkBox(){
  const [value,setValue]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  async function checkLink(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");setError(false);
    try{
      const response=await fetch("/api/affiliate/recognize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:value})});
      const result=await response.json();
      if(!response.ok||!result.ok)throw new Error(result.error||"Tautan belum dapat diperiksa.");
      setMessage(result.message);
    }catch(e){setError(true);setMessage(e instanceof Error?e.message:"Tautan belum dapat diperiksa. Coba lagi.");}
    finally{setBusy(false);}
  }
  return <section className="affiliate-link-box" aria-label="Pemeriksa tautan marketplace">
    <form className="affiliate-link-form" onSubmit={checkLink}>
      <label className="affiliate-link-input-wrap">
        <span aria-hidden="true">🔗</span>
        <input type="url" inputMode="url" autoComplete="url" value={value}
          onChange={event=>{setValue(event.target.value);setMessage("");}}
          placeholder="Tempel link produk marketplace di sini"
          aria-label="Tautan produk marketplace" required maxLength={2048}/>
      </label>
      <button className="affiliate-link-submit" type="submit" disabled={busy}>{busy?"Memeriksa…":"Periksa link"}</button>
    </form>
    {message&&<p className={error?"affiliate-link-hint is-error":"affiliate-link-hint"} role="status">{message}</p>}
    <p className="affiliate-link-caption">Shopee · Blibli · Lazada · TikTok Shop · Tokopedia</p>
  </section>;
}
