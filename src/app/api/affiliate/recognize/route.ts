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

async function expandShopeeShortLink(url:URL):Promise<URL|null>{
  if(!isShopeeShortLink(url))return url;
  try{
    const response=await fetch(url.toString(),{
      method:"GET",
      redirect:"follow",
      headers:{"User-Agent":"Mozilla/5.0 (compatible; NatusERP SmartLink/1.0)","Accept":"text/html,application/xhtml+xml"},
      signal:AbortSignal.timeout(8000)
    });
    const destination=new URL(response.url);
    if((destination.hostname==="shopee.co.id"||destination.hostname==="www.shopee.co.id")
      && /^\/product\/\d+\/\d+\/?$/.test(destination.pathname))return destination;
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
