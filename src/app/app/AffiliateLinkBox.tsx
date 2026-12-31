"use client";

import { useMemo, useState } from "react";

type Marketplace = "Shopee" | "Blibli" | "Lazada" | "TikTok Shop" | "Tokopedia";
type Detection = { marketplace: Marketplace; url: string } | { error: string } | null;

function detectMarketplace(raw: string): Detection {
  const value=raw.trim();
  if(!value)return null;
  try {
    const url=new URL(/^https?:\/\//i.test(value)?value:`https://${value}`);
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    const rules:Array<[Marketplace,string[]]>=[
      ["Shopee",["shopee.co.id","shope.ee","s.shopee.co.id"]],
      ["Blibli",["blibli.com","blib.li"]],
      ["Lazada",["lazada.co.id","lazada.com","s.lazada.co.id","c.lazada.co.id"]],
      ["TikTok Shop",["tiktok.com","vt.tiktok.com","vm.tiktok.com"]],
      ["Tokopedia",["tokopedia.com","tk.tokopedia.com"]]
    ];
    const found=rules.find(([,domains])=>domains.some(domain=>host===domain||host.endsWith(`.${domain}`)));
    return found?{marketplace:found[0],url:url.toString()}:{error:"Domain belum dikenali. Tempel tautan Shopee, Blibli, Lazada, TikTok Shop, atau Tokopedia."};
  } catch {
    return {error:"Format tautan belum valid. Tempel URL marketplace yang lengkap."};
  }
}

export function AffiliateLinkBox(){
  const [value,setValue]=useState("");
  const [checked,setChecked]=useState(false);
  const detection=useMemo(()=>detectMarketplace(value),[value]);
  const message=checked?(detection&&"marketplace" in detection?`Tautan ${detection.marketplace} dikenali. Generator affiliate belum diaktifkan.`:detection?.error||"Tempel tautan produk terlebih dahulu."):null;
  return <section className="affiliate-link-box" aria-label="Pemeriksa tautan marketplace">
    <form className="affiliate-link-form" onSubmit={event=>{event.preventDefault();setChecked(true);}}>
      <label className="affiliate-link-input-wrap">
        <span aria-hidden="true">🔗</span>
        <input type="url" inputMode="url" autoComplete="url" value={value}
          onChange={event=>{setValue(event.target.value);setChecked(false);}}
          placeholder="Tempel link produk marketplace di sini"
          aria-label="Tautan produk marketplace"/>
      </label>
      <button className="affiliate-link-submit" type="submit">Periksa link</button>
    </form>
    {message&&<p className={detection&&"marketplace" in detection?"affiliate-link-hint":"affiliate-link-hint is-error"} role="status">{message}</p>}
    <p className="affiliate-link-caption">Shopee · Blibli · Lazada · TikTok Shop · Tokopedia</p>
  </section>;
}
