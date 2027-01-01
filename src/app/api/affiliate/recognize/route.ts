import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getOrganizationContext } from "@/app/app/organization-context";
import { resolveAffiliateMarketplace } from "@/lib/affiliate/accounts";
import { generateShopeeAffiliateUrl } from "@/lib/affiliate/shopee-url.mjs";

function looksLikeAffiliateLink(marketplace:string,url:URL){
  if(marketplace!=="Shopee")return false;
  const directAffiliate=(url.searchParams.get("mmp_pid")==="an_11393331057" || url.searchParams.get("utm_source")==="an_11393331057" || url.searchParams.get("affiliate_id")==="11393331057")
    && (url.searchParams.get("utm_medium")==="affiliates" || url.searchParams.has("affiliate_id"));
  const officialRedirect=(url.hostname==="s.shopee.co.id" || url.hostname==="shope.ee")
    && url.pathname==="/an_redir"
    && url.searchParams.get("affiliate_id")==="11393331057"
    && Boolean(url.searchParams.get("sub_id"));
  return directAffiliate || officialRedirect;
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
    const value=candidate
      .replace(/&amp;/g,"&")
      .replace(/\\\\u0026/gi,"&")
      .replace(/\\\\\\//g,"/");
    const parsed=new URL(value,base);
    if(parsed.protocol!=="https:"||!isAllowedShopeeHost(parsed.hostname))return null;
    if(!/^\\/product\\/\\d+\\/\\d+\\/?$/.test(parsed.pathname))return null;
    return parsed;
  }catch{return null;}
}

function extractProductFromHtml(html:string,base:URL):URL|null{
  const source=html.slice(0,1_000_000);
  const patterns=[
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"' >]+)[^"']*["']/i,
    /(?:window\\.)?location(?:\\.href)?\\s*=\\s*["']([^"']+)["']/i,
    /["'](?:url|redirect|redirectUrl|deep_link)["']\\s*:\\s*["']([^"']+)["']/i
  ];
  for(const pattern of patterns){
    const match=source.match(pattern);
    if(match?.[1]){
      const product=asShopeeProductUrl(match[1],base);
      if(product)return product;
    }
  }
  // Some Shopee interstitials embed the product URL in a JSON/script payload.
  const candidates=source.match(/https?:\\?\\?\\?["']?[^\\s"'<>]{1,2048}/gi)||[];
  for(const raw of candidates){
    const candidate=raw.replace(/^["']|["']$/g,"").replace(/\\\\u0026/gi,"&").replace(/\\\\\\//g,"/");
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
      if(response.ok&&(/text\\/html|application\\/json/i.test(type)||type==="")){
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
    const productUrl=await expandShopeeShortLink(parsed);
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


  return NextResponse.json({
    ok:true, marketplace:result.label, affiliateDetected,
    generated:false, affiliateLink:affiliateDetected?result.url:null,
    message:affiliateDetected
      ? `Tautan ${result.label} terdeteksi memiliki parameter affiliate. Link asli dipertahankan; status komisi tetap mengikuti validasi marketplace.`
      : `Tautan ${result.label} dikenali, tetapi belum terdeteksi sebagai link affiliate. Gunakan link hasil fitur affiliate resmi marketplace.`
  });
}
