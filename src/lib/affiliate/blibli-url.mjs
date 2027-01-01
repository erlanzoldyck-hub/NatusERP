const AFFILIATE_ID = "6a7b694de0bc110921e8e46a";

function memberToken(memberId) {
  const token = memberId.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16);
  if (!token) throw new Error("Identitas member tidak valid untuk tracking Blibli.");
  return token;
}

export function generateBlibliAffiliateUrl(input, memberId) {
  if (typeof input !== "string" || input.trim().length < 12 || input.length > 4096) throw new Error("Tempel URL produk Blibli lengkap yang valid.");
  if (typeof memberId !== "string" || !memberId.trim()) throw new Error("Identitas member tidak ditemukan. Silakan masuk kembali.");
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error("URL Blibli tidak valid."); }
  if (url.protocol !== "https:") throw new Error("URL Blibli harus menggunakan HTTPS.");
  if (url.username || url.password) throw new Error("URL dengan kredensial tidak diizinkan.");
  if (url.hostname !== "blibli.com" && url.hostname !== "www.blibli.com") throw new Error("Domain harus blibli.com atau www.blibli.com. Untuk shortlink, tempel URL produk lengkap.");
  if (!/^\\/p\\//.test(url.pathname)) throw new Error("Tempel URL produk Blibli lengkap.");
  const params = url.searchParams;
  for (const key of [...params.keys()]) if (key.toLowerCase().startsWith("utm_")) params.delete(key);
  params.set("utm_campaign", "product_share");
  params.set("utm_content", "-" + memberToken(memberId) + "-NatusERP");
  params.set("utm_medium", "aff_" + AFFILIATE_ID);
  params.set("utm_source", "affiliates");
  url.hash = "";
  return url.toString();
}

export { AFFILIATE_ID as BLIBLI_AFFILIATE_ID };