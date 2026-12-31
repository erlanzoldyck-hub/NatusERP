const AFFILIATE_ID = "11393331057";
const SHOPEE_TEMPLATE = {
  exp_group: "rollout",
  mmp_pid: "an_11393331057",
  uls_trackid: "57gi3a6p01am",
  utm_campaign: "-",
  utm_medium: "affiliates",
  utm_source: "an_11393331057",
  utm_term: "g3u5r9jhcxbq",
};

export function generateShopeeAffiliateUrl(input, memberId) {
  if (typeof input !== "string" || input.trim().length < 8 || input.length > 4096) {
    throw new Error("Tempel URL produk Shopee yang valid.");
  }
  if (typeof memberId !== "string" || !memberId.trim()) {
    throw new Error("Identitas member tidak ditemukan. Silakan masuk kembali.");
  }

  let url;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("URL Shopee tidak valid.");
  }

  if (url.protocol !== "https:") throw new Error("URL Shopee harus menggunakan HTTPS.");
  if (url.username || url.password) throw new Error("URL dengan kredensial tidak diizinkan.");
  if (url.hostname !== "shopee.co.id" && url.hostname !== "www.shopee.co.id") {
    throw new Error("Domain harus shopee.co.id atau www.shopee.co.id.");
  }
  if (!/^\/product\/\d+\/\d+\/?$/.test(url.pathname)) {
    throw new Error("Tempel URL produk Shopee lengkap dengan ID toko dan produk.");
  }

  const params = new URLSearchParams();
  params.set("exp_group", SHOPEE_TEMPLATE.exp_group);
  params.set("mmp_pid", SHOPEE_TEMPLATE.mmp_pid);
  params.set("uls_trackid", SHOPEE_TEMPLATE.uls_trackid);
  params.set("utm_campaign", SHOPEE_TEMPLATE.utm_campaign);
  params.set("utm_content", `NatusERP-${memberId.trim()}---`);
  params.set("utm_medium", SHOPEE_TEMPLATE.utm_medium);
  params.set("utm_source", SHOPEE_TEMPLATE.utm_source);
  params.set("utm_term", SHOPEE_TEMPLATE.utm_term);
  url.search = params.toString();
  url.hash = "";
  return url.toString();
}

export { AFFILIATE_ID as SHOPEE_AFFILIATE_ID };
