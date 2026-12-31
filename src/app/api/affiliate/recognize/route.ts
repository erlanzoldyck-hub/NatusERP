import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { resolveAffiliateMarketplace } from "@/lib/affiliate/accounts";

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
  const isExistingAffiliateLink = result.marketplace === "lazada" && (
    result.url.includes("from_affiliate=1") ||
    result.url.includes("exlaz=") ||
    result.url.includes("laz_token=") ||
    (new URL(result.url).hostname === "s.lazada.co.id" && new URL(result.url).pathname.startsWith("/s."))
  );
  return NextResponse.json({
    ok:true,
    marketplace:result.label,
    generatorReady:result.generatorReady,
    affiliateLinkDetected:isExistingAffiliateLink,
    message:isExistingAffiliateLink
      ? "Link affiliate Lazada terdeteksi. Tautan asli dan parameter tracking dipertahankan."
      : `Tautan ${result.label} berhasil dikenali. Link produk biasa belum dikonversi menjadi link affiliate.`
  });
}
