const AFFILIATE_ID = "493630302";

function memberToken(memberId) {
  const token = memberId.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16).toUpperCase();
  if (!token) throw new Error("Identitas member tidak valid untuk tracking Lazada.");
  return token;
}

export function generateLazadaAffiliateUrl(input, memberId) {
  if (typeof input !== "string" || input.trim().length < 12 || input.length > 4096) throw new Error("Tempel URL produk Lazada lengkap yang valid.");
  if (typeof memberId !== "string" || !memberId.trim()) throw new Error("Identitas member tidak ditemukan. Silakan masuk kembali.");
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error("URL Lazada tidak valid."); }
  if (url.protocol !== "https:") throw new Error("URL Lazada harus menggunakan HTTPS.");
  if (url.username || url.password) throw new Error("URL dengan kredensial tidak diizinkan.");
  if (url.hostname !== "lazada.co.id" && url.hostname !== "www.lazada.co.id") throw new Error("Domain harus lazada.co.id atau www.lazada.co.id.");
  if (!url.pathname.startsWith("/products/")) throw new Error("Tempel URL halaman produk Lazada lengkap.");
  url.searchParams.set("from_affiliate", "1");
  url.searchParams.set("sub_aff_id", AFFILIATE_ID);
  url.searchParams.set("sub_id1", "NatusERP");
  url.searchParams.set("sub_id2", memberToken(memberId));
  url.hash = "";
  return url.toString();
}

export { AFFILIATE_ID as LAZADA_AFFILIATE_ID };