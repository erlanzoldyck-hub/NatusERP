import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getOrganizationContext } from "@/app/app/organization-context";
import { resolveAffiliateMarketplace } from "@/lib/affiliate/accounts";
import { generateShopeeAffiliateUrl } from "@/lib/affiliate/shopee-url.mjs";
import { generateBlibliAffiliateUrl } from "@/lib/affiliate/blibli-url.mjs";
import { generateLazadaAffiliateUrl } from "@/lib/affiliate/lazada-url.mjs";

function looksLikeAffiliateLink(marketplace:string,url:URL){
  if(marketplace==="Shopee"){
    const directAffiliate=(url.searchParams.get("mmp_pid")==="an_11393331057" || url.searchParams.get("utm_source")==="an_11393331057" || url.searchParams.get("affiliate_id")==="11393331057")
      && (url.searchParams.get("utm_medium")==="affiliates" || url.searchParams.has("affiliate_id"));
    const officialRedirect=(url.hostname==="s.shopee.co.id" || url.hostname==="shope.ee")
      && url.pathname==="/an_redir"
      && url.searchParams.get("affiliate_id")==="11393331057"
      && Boolean(url.searchParams.get("sub_id"));
    return directAffiliate || officialRedirect;
  }
  if(marketplace==="Blibli"){
    return url.searchParams.get("utm_source")==="affiliates"
      && url.searchParams.get("utm_medium")==="aff_6a7b694de0bc110921e8e46a"
      && /^-[a-z0-9]{16}-NatusERP$/.test(url.searchParams.get("utm_content")||"");
  }
  if(marketplace==="Lazada"){
    return url.searchParams.get("from_affiliate")==="1"
      && url.searchParams.get("sub_aff_id")==="493630302"
      && url.searchParams.get("sub_id1")==="NatusERP"
      && /^[A-Z0-9]{16}$/.test(url.searchParams.get("sub_id2")||"");
  }
  return false;
}

function isShopeeShortLink(url:URL){
  const host=url.hostname.toLowerCase();
  return (host==="s.shopee.co.id" || host==="shope.ee") && (url.pathname==="/an_redir" || /^\/[A-Za-z0-9]{5,20}\/?$/.test(url.pathname));
}

function isAllowedShopeeHost(hostname:string){
  const host=hostname.toLowerCase();
  return host==="shopee.co.id" || host.endsWith(".shopee.co.id") || host==="shope.ee";
}

function asShopeeProductUrl(candidate:string,base:URL):URL|null{
  try{
    const value=candidate.replace(/&amp;/g,"&").replaceAll("\\u0026","&").replaceAll("\\/","/");
    const parsed=new URL(value,base);
    if(parsed.protocol!=="https:"||!isAllowedShopeeHost(parsed.hostname))return null;
    const productMatch=parsed.pathname.match(/^\/(?:product|opaanlp)\/(\d+)\/(\d+)\/?$/);
    const slugMatch=parsed.pathname.match(/-i\.(\d+)\.(\d+)(?:[/?]|$)/);
    const match=productMatch||slugMatch;
    if(!match)return null;
    // Normalize canonical product paths and app-share slug URLs.
    return new URL(`https://shopee.co.id/product/${match[1]}/${match[2]}`);
  }catch{return null;}
}

function extractProductFromHtml(html:string,base:URL):URL|null{
  const source=html.slice(0,1_000_000);
  // Shopee short-link landing pages expose the real destination in CONFIG.httpUrl.
  const configMatch=source.match(/httpUrl\s*:\s*["']([^"']+)["']/i);
  if(configMatch?.[1]){
    const raw=configMatch[1]
      .replaceAll("\\/","/")
      .replaceAll("\\u0026","&")
      .replace(/&amp;/g,"&");
    const product=asShopeeProductUrl(raw,base);
    if(product)return product;
  }
  const attributes=source.matchAll(/(?:href|content|src)=["']([^"']+)["']/gi);
  for(const match of attributes){
    const raw=match[1].replace(/&amp;/g,"&").replaceAll("\\u0026","&").replaceAll("\\/","/");
    const candidates=[raw];
    try{candidates.push(decodeURIComponent(raw));}catch{}
    for(const candidate of candidates){
      const product=asShopeeProductUrl(candidate,base);
      if(product)return product;
    }
  }
  const absoluteUrls=source.match(/https?:\/\/[^"'\s<>]{1,2048}/gi)||[];
  for(const raw of absoluteUrls){
    const candidate=raw.replaceAll("\\u0026","&").replaceAll("\\/","/");
    const product=asShopeeProductUrl(candidate,base);
    if(product)return product;
  }
  return null;
}

async function expandShopeeShortLink(input:URL):Promise<URL|null>{
  if(!isShopeeShortLink(input))return input;
  let current=new URL(input.toString());
  const controller=AbortSignal.timeout(14000);
  try{
    for(let hop=0;hop<7;hop++){
      if(!isAllowedShopeeHost(current.hostname))return null;
      const response=await fetch(current.toString(),{
        method:"GET",
        redirect:"manual",
        headers:{
          "User-Agent":"Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
          "Accept":"text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          "Accept-Language":"id-ID,id;q=0.9,en;q=0.8"
        },
        signal:controller
      });
      if([301,302,303,307,308].includes(response.status)){
        const location=response.headers.get("location");
        if(!location)return null;
        const next=new URL(location,current);
        if(next.protocol!=="https:"||!isAllowedShopeeHost(next.hostname))return null;
        const product=asShopeeProductUrl(next.toString(),current);
        if(product)return product;
        current=next;
        continue;
      }
      const direct=asShopeeProductUrl(response.url||current.toString(),current);
      if(direct)return direct;
      const type=response.headers.get("content-type")||"";
      if(response.ok&&(/text\/html|application\/json/i.test(type)||type==="")){
        const html=await response.text();
        const product=extractProductFromHtml(html,current);
        if(product)return product;
      }
      return null;
    }
  }catch{
    return null;
  }
  return null;
}

function isAllowedBlibliHost(hostname:string){
  const host=hostname.toLowerCase();
  return host==="blibli.com"||host.endsWith(".blibli.com");
}

async function expandBlibliShortLink(input:URL):Promise<URL|null>{
  if(input.hostname.toLowerCase()!=="s.blibli.com")return input;
  let current=new URL(input.toString());
  try{
    for(let hop=0;hop<6;hop++){
      if(!isAllowedBlibliHost(current.hostname))return null;
      const response=await fetch(current.toString(),{method:"GET",redirect:"manual",headers:{"User-Agent":"Mozilla/5.0","Accept":"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(10000)});
      if([301,302,303,307,308].includes(response.status)){
        const location=response.headers.get("location");
        if(!location)return null;
        const next=new URL(location,current);
        if(next.protocol!=="https:"||!isAllowedBlibliHost(next.hostname))return null;
        current=next;
        if(current.hostname.toLowerCase()!=="s.blibli.com"&&/^\/p\//.test(current.pathname))return current;
        continue;
      }
      const finalUrl=new URL(response.url||current.toString());
      if(finalUrl.protocol==="https:"&&isAllowedBlibliHost(finalUrl.hostname)&&/^\/p\//.test(finalUrl.pathname))return finalUrl;
      return null;
    }
  }catch{return null;}
  return null;
}

export async function POST(request:Request){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({ok:false,error:"Silakan masuk kembali."},{status:401});
  if(user.app_metadata?.account_type==="employee")return NextResponse.json({ok:false,error:"Fitur ini hanya tersedia untuk akun member."},{status:403});
  let body:unknown;
  try{body=await request.json()}catch{return NextResponse.json({ok:false,error:"Permintaan tidak valid."},{status:400})}
  const url=body&&typeof body==="object"&&"url" in body?(body as {url:unknown}).url:null;
  if(typeof url!=="string"||url.trim().length<8||url.length>4096)return NextResponse.json({ok:false,error:"Tempel tautan produk yang valid."},{status:400});
  const originalUrl=url.trim();
  const result=resolveAffiliateMarketplace(originalUrl);
  if(!result)return NextResponse.json({ok:false,error:"Domain marketplace tidak dikenali atau format tautan tidak valid."},{status:422});
  const parsed=new URL(result.url);
  const affiliateDetected=looksLikeAffiliateLink(result.label,parsed);

  if(result.marketplace==="shopee" && !affiliateDetected){
    const productUrl=isShopeeShortLink(parsed) ? await expandShopeeShortLink(parsed) : asShopeeProductUrl(parsed.toString(),parsed);
    if(!productUrl){
      return NextResponse.json({
        ok:false,marketplace:result.label,generated:false,unverifiedShortLink:true,raw_url:originalUrl,
        error:"Link pendek Shopee belum berhasil diarahkan ke halaman produk. Coba tempel link panjang produk Shopee."
      },{status:422});
    }
    let generatedUrl:string;
    try{
      generatedUrl=generateShopeeAffiliateUrl(productUrl.toString(),user.id);
    }catch(error){
      return NextResponse.json({
        ok:false,marketplace:result.label,generated:false,raw_url:originalUrl,
        error:error instanceof Error?error.message:"URL Shopee tidak dapat diproses."
      },{status:422});
    }

    const {organization}=await getOrganizationContext(supabase,user.id);
    if(!organization?.id){
      return NextResponse.json({ok:false,error:"Pilih atau buat organisasi aktif sebelum menyimpan link affiliate."},{status:403});
    }

    const {data:saved,error:saveError}=await supabase.from("affiliate_smart_links").insert({
      organization_id:organization.id,
      created_by:user.id,
      marketplace:"shopee",
      original_url:originalUrl,
      generated_url:generatedUrl
    }).select("id,member_id,created_at").single();

    if(saveError||!saved){
      return NextResponse.json({
        ok:false,error:"Link Shopee berhasil disiapkan, tetapi riwayatnya belum bisa disimpan ke organisasi aktif."
      },{status:503});
    }

    return NextResponse.json({
      ok:true,marketplace:result.label,affiliateDetected:true,generated:true,
      generated_url:generatedUrl,affiliateLink:generatedUrl,original_url:originalUrl,
      member_id:saved.member_id,created_at:saved.created_at,record_id:saved.id,
      message:"Link affiliate Shopee NatusERP berhasil dibuat dengan UID member dari sesi login."
    });
  }


  if(result.marketplace==="blibli" && !affiliateDetected){
    let generatedUrl:string;
    const productUrl=await expandBlibliShortLink(parsed);
    if(!productUrl)return NextResponse.json({ok:false,marketplace:result.label,generated:false,error:"Shortlink Blibli belum berhasil diarahkan. Coba buka link dan tempel URL produk lengkap."},{status:422});
    try{generatedUrl=(generateBlibliAffiliateUrl as (input:string,memberId:string)=>string)(productUrl.toString(),user.id);}
    catch(error){return NextResponse.json({ok:false,marketplace:result.label,generated:false,error:error instanceof Error?error.message:"URL Blibli tidak dapat diproses."},{status:422});}
    const {organization}=await getOrganizationContext(supabase,user.id);
    if(!organization?.id)return NextResponse.json({ok:false,error:"Pilih atau buat organisasi aktif sebelum menyimpan link affiliate."},{status:403});
    const {data:saved,error:saveError}=await supabase.from("affiliate_smart_links").insert({organization_id:organization.id,created_by:user.id,marketplace:"blibli",original_url:originalUrl,generated_url:generatedUrl}).select("id,member_id,created_at").single();
    if(saveError||!saved)return NextResponse.json({ok:false,error:"Link Blibli berhasil disiapkan, tetapi riwayatnya belum bisa disimpan."},{status:503});
    return NextResponse.json({ok:true,marketplace:result.label,affiliateDetected:true,generated:true,generated_url:generatedUrl,affiliateLink:generatedUrl,original_url:originalUrl,member_id:saved.member_id,created_at:saved.created_at,record_id:saved.id,message:"Link affiliate Blibli NatusERP berhasil dibuat dengan tracking NatusERP dan kode member."});
  }

  if(result.marketplace==="lazada" && !affiliateDetected){
    let productUrl:URL|null=parsed;
    if(parsed.hostname.toLowerCase()==="s.lazada.co.id"){
      let current=new URL(parsed.toString());
      productUrl=null;
      try{
        for(let hop=0;hop<6;hop++){
          if(current.protocol!=="https:"||current.hostname.toLowerCase()!=="s.lazada.co.id"&&current.hostname.toLowerCase()!=="lazada.co.id"&&current.hostname.toLowerCase()!=="www.lazada.co.id")break;
          const response=await fetch(current.toString(),{method:"GET",redirect:"manual",headers:{"User-Agent":"Mozilla/5.0","Accept":"text/html,application/xhtml+xml"},signal:AbortSignal.timeout(10000)});
          if([301,302,303,307,308].includes(response.status)){
            const location=response.headers.get("location");
            if(!location)break;
            const next=new URL(location,current);
            if(next.protocol!=="https:"||!["s.lazada.co.id","lazada.co.id","www.lazada.co.id"].includes(next.hostname.toLowerCase()))break;
            current=next;
            if((current.hostname==="lazada.co.id"||current.hostname==="www.lazada.co.id")&&current.pathname.startsWith("/products/")){productUrl=current;break;}
            continue;
          }
          const finalUrl=new URL(response.url||current.toString());
          if(response.ok&&finalUrl.protocol==="https:"&&["lazada.co.id","www.lazada.co.id"].includes(finalUrl.hostname)&&finalUrl.pathname.startsWith("/products/"))productUrl=finalUrl;
          break;
        }
      }catch{productUrl=null;}
    }
    if(!productUrl)return NextResponse.json({ok:false,marketplace:result.label,generated:false,error:"Shortlink Lazada belum berhasil diarahkan. Buka link lalu tempel URL produk Lazada lengkap."},{status:422});
    let generatedUrl:string;
    try{generatedUrl=generateLazadaAffiliateUrl(productUrl.toString(),user.id);}
    catch(error){return NextResponse.json({ok:false,marketplace:result.label,generated:false,error:error instanceof Error?error.message:"URL Lazada tidak dapat diproses."},{status:422});}
    const {organization}=await getOrganizationContext(supabase,user.id);
    if(!organization?.id)return NextResponse.json({ok:false,error:"Pilih atau buat organisasi aktif sebelum menyimpan link affiliate."},{status:403});
    const {data:saved,error:saveError}=await supabase.from("affiliate_smart_links").insert({organization_id:organization.id,created_by:user.id,marketplace:"lazada",original_url:originalUrl,generated_url:generatedUrl}).select("id,member_id,created_at").single();
    if(saveError||!saved)return NextResponse.json({ok:false,error:"Link Lazada berhasil disiapkan, tetapi riwayatnya belum bisa disimpan."},{status:503});
    return NextResponse.json({ok:true,marketplace:result.label,affiliateDetected:true,generated:true,generated_url:generatedUrl,affiliateLink:generatedUrl,original_url:originalUrl,member_id:saved.member_id,created_at:saved.created_at,record_id:saved.id,message:"Link affiliate Lazada NatusERP berhasil dibuat dengan Sub ID 1 NatusERP dan Sub ID 2 kode member."});
  }

  return NextResponse.json({
    ok:true, marketplace:result.label, affiliateDetected,
    generated:false, affiliateLink:affiliateDetected?result.url:null,
    message:affiliateDetected
      ? `Tautan ${result.label} terdeteksi memiliki parameter affiliate. Link asli dipertahankan; status komisi tetap mengikuti validasi marketplace.`
      : `Tautan ${result.label} dikenali, tetapi belum terdeteksi sebagai link affiliate. Gunakan link hasil fitur affiliate resmi marketplace.`
  });
}
