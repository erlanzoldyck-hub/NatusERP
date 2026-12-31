import { randomUUID } from "node:crypto";

const AFFILIATE_ID = "11393331057";
const SHORT_LINK_BASE = "https://s.shopee.co.id/an_redir";

function buildSubId(memberId) {
  const memberToken = memberId.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!memberToken) {
    throw new Error("Identitas member tidak valid untuk Sub ID Shopee.");
  }

  // Shopee documents five hyphen-separated Sub ID segments:
  // sub-publisher id, network click id, referral source, custom value, custom value.
  // A fresh click token identifies each generated link; memberToken ties it to its owner.
  const clickToken = randomUUID().replace(/-/g, "").slice(0, 20);
  return ["NATUSERP", clickToken, "WEB", memberToken.slice(0, 32), "SMARTLINK"].join("-");
}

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

  const originLink = encodeURIComponent(url.toString());
  const subId = encodeURIComponent(buildSubId(memberId.trim()));

  // Official Shopee an_redir format. Shopee itself fills dynamic
  // uls_trackid and utm_term after redirect; never fabricate those values.
  return `${SHORT_LINK_BASE}?origin_link=${originLink}?&affiliate_id=${AFFILIATE_ID}&sub_id=${subId}`;
}

export { AFFILIATE_ID as SHOPEE_AFFILIATE_ID };
