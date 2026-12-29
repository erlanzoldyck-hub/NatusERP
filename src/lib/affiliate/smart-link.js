const AFFILIATE_IDS = Object.freeze({
  shopee: "11393331057",
  lazada: "493630302",
  blibli: "6a7b694de0bc110921e8e46a",
  tiktok: "7719901176270963732",
  tokopedia: "7719901176270963732"
});

const MARKETPLACES = Object.freeze([
  { key: "shopee", label: "Shopee", domains: ["shopee.co.id", "shopee.ee"], mode: "automatic" },
  { key: "lazada", label: "Lazada", domains: ["lazada.co.id"], mode: "official" },
  { key: "blibli", label: "Blibli", domains: ["blibli.com"], mode: "official" },
  { key: "tiktok", label: "TikTok Shop", domains: ["tiktok.com"], mode: "official" },
  { key: "tokopedia", label: "Tokopedia", domains: ["tokopedia.com", "tokopedia.link"], mode: "official" }
]);

function detectMarketplace(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^www\./, "");
  return MARKETPLACES.find((item) => item.domains.some((domain) => host === domain || host.endsWith("." + domain))) || null;
}

function buildSmartLink(rawInput, clickId) {
  const input = String(rawInput || "").trim();
  if (!input || input.length > 2048) return { status: "invalid", message: "Masukkan URL produk yang valid (maksimal 2.048 karakter)." };

  let url;
  try { url = new URL(input); } catch { return { status: "invalid", message: "Format URL belum valid. Salin alamat lengkap dari marketplace." }; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { status: "invalid", message: "Hanya URL HTTPS marketplace yang diizinkan." };
  }

  const marketplace = detectMarketplace(url.hostname);
  if (!marketplace) return { status: "unsupported", message: "Domain ini belum didukung. Gunakan URL resmi Shopee, Lazada, Blibli, TikTok, atau Tokopedia." };

  if (marketplace.key !== "shopee") {
    return {
      status: "official_required",
      platform: marketplace.key,
      platformLabel: marketplace.label,
      message: "Untuk menjaga atribusi komisi, buat link melalui fitur Affiliate resmi platform ini lalu tempelkan hasilnya. ID akun saja tidak cukup untuk membentuk link yang valid."
    };
  }

  const currentAffiliateId = url.searchParams.get("affiliate_id");
  const source = url.searchParams.get("utm_source") || "";
  const sourceMatch = source.match(/^an_(\d+)$/);
  if (currentAffiliateId && currentAffiliateId !== AFFILIATE_IDS.shopee) {
    return { status: "conflict", platform: "shopee", message: "URL ini sudah memakai Affiliate ID lain. Link tidak diubah agar atribusi komisi tidak tertimpa." };
  }
  if (sourceMatch && sourceMatch[1] !== AFFILIATE_IDS.shopee) {
    return { status: "conflict", platform: "shopee", message: "URL ini sudah mengarah ke Affiliate ID lain. Link tidak diubah." };
  }
  if (currentAffiliateId === AFFILIATE_IDS.shopee || sourceMatch?.[1] === AFFILIATE_IDS.shopee) {
    return { status: "already_affiliate", platform: "shopee", url: url.toString(), message: "Link sudah memuat Affiliate ID Shopee yang dikonfigurasi; link dipertahankan." };
  }
  if (url.hostname.toLowerCase() === "shopee.ee" || url.hostname.toLowerCase() === "s.shopee.co.id") {
    return { status: "official_required", platform: "shopee", platformLabel: "Shopee", message: "Ini tautan pendek/redirect Shopee. Tempelkan URL produk asli agar Smart Link dapat membungkusnya tanpa merusak redirect." };
  }

  const normalizedClickId = String(clickId || "").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 32);
  if (normalizedClickId.length < 8) return { status: "invalid", message: "ID klik tidak valid. Coba buat link sekali lagi." };
  const subId = ["natus", "erp", normalizedClickId, "member", "share"].join("-");
  const affiliateUrl = new URL("https://s.shopee.co.id/an_redir");
  affiliateUrl.searchParams.set("origin_link", url.toString());
  affiliateUrl.searchParams.set("affiliate_id", AFFILIATE_IDS.shopee);
  affiliateUrl.searchParams.set("sub_id", subId);
  return {
    status: "generated",
    platform: "shopee",
    url: affiliateUrl.toString(),
    message: "Link Shopee dibentuk dengan Affiliate ID dan Sub ID NatusERP."
  };
}

module.exports = { AFFILIATE_IDS, MARKETPLACES, detectMarketplace, buildSmartLink };
