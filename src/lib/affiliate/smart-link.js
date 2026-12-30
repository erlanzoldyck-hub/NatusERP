const MARKETPLACE_HOSTS = Object.freeze({
  shopee: ["shopee.co.id", "s.shopee.co.id", "shp.ee", "id.shp.ee", "shope.ee"],
  lazada: ["lazada.co.id", "s.lazada.co.id", "lazada.com", "lzd.co"],
  blibli: ["blibli.com", "s.blibli.com", "blib.li", "blibli.onelink.me"],
  // vt.tokopedia.com is the observed TikTok Shop share shortlink in the owner's real-device test.
  tiktok: ["tiktok.com", "www.tiktok.com", "shop.tiktok.com", "vt.tiktok.com", "vm.tiktok.com", "vt.tokopedia.com", "shop-id.tokopedia.com"],
  tokopedia: ["tokopedia.com", "www.tokopedia.com", "tokopedia.link", "tk.tokopedia.com"]
});

function detectAffiliateMarketplace(rawInput) {
  let url;
  try { url = new URL(String(rawInput || "").trim()); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (host === "vt.tokopedia.com" || host === "shop-id.tokopedia.com" ||
      host === "tiktok.com" || host === "www.tiktok.com" ||
      host === "shop.tiktok.com" || host === "vm.tiktok.com") return "tiktok";
  if (host === "tk.tokopedia.com" || host === "tokopedia.com" ||
      host === "www.tokopedia.com" || host === "tokopedia.link") return "tokopedia";
  for (const [marketplace, hosts] of Object.entries(MARKETPLACE_HOSTS)) {
    if (hosts.includes(host)) return marketplace;
  }
  return null;
}

function validateAffiliateDestination(rawInput, marketplace) {
  const input = String(rawInput || "").trim();
  if (!input || input.length < 12 || input.length > 4096) {
    return { ok: false, message: "Masukkan URL marketplace yang valid (12–4.096 karakter)." };
  }
  let url;
  try { url = new URL(input); } catch {
    return { ok: false, message: "Format URL belum valid. Salin tautan lengkap dari marketplace." };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { ok: false, message: "Hanya URL HTTPS marketplace resmi tanpa kredensial atau port khusus yang diizinkan." };
  }
  const allowed = MARKETPLACE_HOSTS[marketplace] || [];
  if (!allowed.includes(url.hostname.toLowerCase())) {
    return { ok: false, message: "Domain tautan tidak cocok dengan marketplace yang terdeteksi." };
  }
  return { ok: true, url: input, host: url.hostname.toLowerCase() };
}

module.exports = { MARKETPLACE_HOSTS, detectAffiliateMarketplace, validateAffiliateDestination };
