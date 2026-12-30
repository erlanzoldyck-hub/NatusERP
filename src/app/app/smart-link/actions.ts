"use server";

import { createClient } from "@/lib/supabase/server";
import { validateAffiliateDestination } from "@/lib/affiliate/smart-link.js";

export type SmartLinkMarketplace = "shopee" | "lazada" | "blibli" | "tiktok" | "tokopedia";
export type SmartLinkActionResult = { ok: true; url: string; token: string } | { ok: false; error: string };

export async function createAffiliateSmartLink(
  organizationId: string,
  marketplace: SmartLinkMarketplace,
  rawUrl: string
): Promise<SmartLinkActionResult> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
    return { ok: false, error: "Workspace tidak valid." };
  }
  if (!["shopee", "lazada", "blibli", "tiktok", "tokopedia"].includes(marketplace)) {
    return { ok: false, error: "Marketplace tidak didukung." };
  }
  const validation = validateAffiliateDestination(rawUrl, marketplace);
  if (!validation.ok) return { ok: false, error: validation.message };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi login berakhir. Silakan masuk lagi." };
  if (user.app_metadata?.account_type === "employee") {
    return { ok: false, error: "Akun karyawan belum memiliki akses membuat Smart Link." };
  }
  const { data: membership, error: membershipError } = await supabase.from("organization_members")
    .select("id").eq("organization_id", organizationId).eq("user_id", user.id)
    .eq("status", "active").maybeSingle();
  if (membershipError || !membership) return { ok: false, error: "Akses workspace tidak dapat diverifikasi." };

  const { data, error } = await supabase.rpc("create_affiliate_smart_link", {
    p_organization_id: organizationId,
    p_marketplace: marketplace,
    p_original_url: validation.url
  });
  if (error) return { ok: false, error: /not authorized/i.test(error.message) ? "Tidak memiliki izin membuat Smart Link di workspace ini." : "Smart Link gagal dibuat. Periksa tautan affiliate dan coba lagi." };
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.tracking_token || !/^nt_[a-f0-9]{32}$/.test(row.tracking_token)) {
    return { ok: false, error: "Token Smart Link tidak valid. Tidak ada link yang ditampilkan." };
  }
  const vercelHost = process.env.VERCEL_URL;
  const origin = vercelHost && /^[a-z0-9.-]+$/i.test(vercelHost)
    ? "https://" + vercelHost
    : process.env.NEXT_PUBLIC_APP_URL || "https://natuserp.vercel.app";
  return { ok: true, token: row.tracking_token, url: origin.replace(/\/$/, "") + "/r/" + row.tracking_token };
}
