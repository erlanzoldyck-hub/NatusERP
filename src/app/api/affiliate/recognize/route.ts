import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAffiliateMarketplace } from "@/lib/affiliate/accounts";

function looksLikeAffiliateLink(marketplace:string,url:URL){
  if(marketplace==="Lazada"){
    return (url.hostname==="s.lazada.co.id" && url.pathname.startsWith("/s.") && (url.searchParams.get("t")||"").startsWith("p-"))
      || (url.hostname.endsWith("lazada.co.id") && url.searchParams.get("from_affiliate")==="1" && url.searchParams.has("exlaz") && url.searchParams.has("laz_token"));
  }
  if(marketplace==="Shopee") return /affiliate|af_id|uls_trackid/i.test(url.search) && (url.searchParams.get("mmp_pid")==="an_11393331057" || url.searchParams.get("utm_source")==="an_11393331057" || /af_id|uls_trackid/i.test(url.search));
  if(marketplace==="Blibli") return (url.hostname==="s.blibli.com" && /^\/[A-Za-z0-9]+\/[A-Za-z0-9]+/.test(url.pathname)) || (url.hostname.endsWith("blibli.com") && url.searchParams.get("utm_source")==="affiliates" && /^aff_/.test(url.searchParams.get("utm_medium")||""));
  if(marketplace==="TikTok Shop") return url.hostname==="shop-id.tokopedia.com" && url.searchParams.get("user_id")==="7719901176270963732" && url.searchParams.has("crm_scenario") && url.searchParams.has("encode_params");
  if(marketplace==="Tokopedia") return /affiliat|extParam/i.test(url.search) || (url.searchParams.has("share_id") && url.searchParams.get("utm_source")==="salinlink");
  return false;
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
  return NextResponse.json({
    ok:true, marketplace:result.label, affiliateDetected,
    affiliateLink:affiliateDetected?result.url:null,
    message:affiliateDetected
      ? `Tautan ${result.label} terdeteksi memiliki parameter affiliate. Link asli dipertahankan; status komisi tetap mengikuti validasi marketplace.`
      : `Tautan ${result.label} dikenali, tetapi belum terdeteksi sebagai link affiliate. Buat/konversi dulu melalui fitur resmi marketplace, lalu tempel hasilnya di sini.`
  });
}
