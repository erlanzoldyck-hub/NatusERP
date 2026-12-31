import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAffiliateMarketplace } from "@/lib/affiliate/accounts";

function looksLikeAffiliateLink(marketplace:string,url:URL){
  if(marketplace==="Lazada"){
    return (url.hostname==="s.lazada.co.id" && url.pathname.startsWith("/s.") && (url.searchParams.get("t")||"").startsWith("p-"))
      || (url.hostname.endsWith("lazada.co.id") && url.searchParams.get("from_affiliate")==="1" && url.searchParams.has("exlaz") && url.searchParams.has("laz_token"));
  }
  if(marketplace==="Shopee") return (url.searchParams.get("mmp_pid")==="an_11393331057" || url.searchParams.get("utm_source")==="an_11393331057" || url.searchParams.get("affiliate_id")==="11393331057") && (url.searchParams.get("utm_medium")==="affiliates" || url.searchParams.has("affiliate_id"));
  if(marketplace==="Blibli") return (url.hostname==="s.blibli.com" && /^\/[A-Za-z0-9]+\/[A-Za-z0-9]+/.test(url.pathname)) || (url.hostname.endsWith("blibli.com") && url.searchParams.get("utm_source")==="affiliates" && /^aff_/.test(url.searchParams.get("utm_medium")||""));
  if(marketplace==="TikTok Shop") return url.hostname==="shop-id.tokopedia.com" && url.searchParams.get("user_id")==="7719901176270963732" && url.searchParams.has("crm_scenario") && url.searchParams.has("encode_params");
  if(marketplace==="Tokopedia") return /affiliat|extParam/i.test(url.search);
  return false;
}

function isShopeeShortLink(url:URL){
  const host=url.hostname.toLowerCase();
  return (host==="s.shopee.co.id" || host==="shope.ee") && /^\/[A-Za-z0-9]{5,20}\/?$/.test(url.pathname);
}

function makeShopeeAffiliateLink(productUrl:URL){
  // Shopee's published affiliate short-link format: an_redir + origin_link + affiliate_id + sub_id.
  const origin=productUrl.toString();
  const subId="NATUSERP-APP-SHARE-LINK-01";
  return `https://s.shopee.co.id/an_redir?origin_link=${encodeURIComponent(origin)}?&affiliate_id=11393331057&sub_id=${encodeURIComponent(subId)}`;
}

function makeBlibliAffiliateLink(productUrl:URL){
  const match=productUrl.pathname.match(/(?:^|\/)is--([^/]+)(?:\/|$)/);
  if(!match)return null;
  const productId=match[1];
  const affiliateUrl=new URL(productUrl.toString());
  const params=new URLSearchParams();
  params.set("ds",productId);
  for(const [key,value] of productUrl.searchParams.entries()){
    if(!["ds","utm_content","utm_medium","utm_source"].includes(key))params.append(key,value);
  }
  params.set("utm_content","-natuserp");
  params.set("utm_medium","aff_6a7b694de0bc110921e8e46a");
  params.set("utm_source","affiliates");
  affiliateUrl.search=params.toString();
  return affiliateUrl.toString();
}

export async function POST(request:Request){
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({ok:false,error:"Silakan masuk kembali."},{status:401});
  if(user.app_metadata?.account_type==="employee")return NextResponse.json({ok:false,error:"Fitur ini hanya tersedia untuk akun member."},{status:403});
  let body:unknown;
  try{body=await request.json()}catch{return NextResponse.json({ok:false,error:"Permintaan tidak valid."},{status:400})}
  const url=body&&typeof body==="object"&&"url" in body?(body as {url:unknown}).url:null;
  if(typeof url!=="string"||url.trim().length<8||url.length>2048)return NextResponse.json({ok:false,error:"Tempel tautan produk yang valid."},{status:400});
  const result=resolveAffiliateMarketplace(url);
  if(!result)return NextResponse.json({ok:false,error:"Domain marketplace tidak dikenali atau format tautan tidak valid."},{status:422});
  const parsed=new URL(result.url);
  const affiliateDetected=looksLikeAffiliateLink(result.label,parsed);

  if(result.marketplace==="blibli" && parsed.hostname.endsWith("blibli.com")){
    const affiliateLink=makeBlibliAffiliateLink(parsed);
    if(affiliateLink){
      return NextResponse.json({
        ok:true,marketplace:result.label,affiliateDetected:true,generated:true,affiliateLink,
        message:"Link affiliate Blibli NatusERP berhasil dibuat memakai ID akun affiliate lu. Komisi tetap mengikuti validasi dan ketentuan Blibli."
      });
    }
    return NextResponse.json({ok:false,error:"ID produk Blibli tidak ditemukan pada tautan ini. Tempel link halaman produk Blibli."},{status:422});
  }

  // Blibli OneLink is an official short-link host; preserve the original redirect URL.
  // The short code does not expose attribution parameters, so do not claim commission verification.
  if(result.marketplace==="blibli" && parsed.hostname==="blibli.onelink.me"){
    return NextResponse.json({
      ok:true,marketplace:result.label,affiliateDetected:false,generated:false,unverifiedShortLink:true,affiliateLink:result.url,
      message:"Link pendek Blibli dikenali dan diteruskan apa adanya. Pastikan link ini berasal dari menu share affiliate akun lu agar tracking komisi mengikuti akun tersebut."
    });
  }

  if(result.marketplace==="shopee" && !affiliateDetected && !isShopeeShortLink(parsed)){
    if(parsed.hostname==="shopee.co.id" || parsed.hostname==="www.shopee.co.id"){
      const affiliateLink=makeShopeeAffiliateLink(parsed);
      return NextResponse.json({
        ok:true,marketplace:result.label,affiliateDetected:true,generated:true,affiliateLink,
        message:"Link affiliate Shopee NatusERP berhasil dibuat memakai ID akun affiliate lu. Komisi tetap mengikuti validasi dan ketentuan Shopee."
      });
    }
  }

  if(result.marketplace==="shopee" && isShopeeShortLink(parsed) && !affiliateDetected){
    return NextResponse.json({
      ok:true,marketplace:result.label,affiliateDetected:false,generated:false,unverifiedShortLink:true,affiliateLink:result.url,
      message:"Link pendek Shopee dikenali dan bisa dibuka. Kode pendeknya tidak memperlihatkan ID affiliate, jadi NatusERP tidak akan mengklaim komisinya terverifikasi. Kalau link ini dibuat dari menu Affiliate > Bagikan, gunakan link asli tersebut."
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
