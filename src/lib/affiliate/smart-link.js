const MARKETPLACE_HOSTS = Object.freeze({
  shopee: ["shopee.co.id", "s.shopee.co.id", "shp.ee", "id.shp.ee", "shope.ee"],
  lazada: ["lazada.co.id", "s.lazada.co.id", "lazada.com", "lzd.co"],
  blibli: ["blibli.com", "blib.li", "blibli.onelink.me"],
  tiktok: ["tiktok.com", "www.tiktok.com", "shop.tiktok.com", "vt.tiktok.com", "vm.tiktok.com"],
  tokopedia: ["tokopedia.com", "www.tokopedia.com", "tokopedia.link", "vt.tokopedia.com", "tk.tokopedia.com"]
});

function validateAffiliateDestination(rawInput, marketplace) {
  const input = String(rawInput || "").trim();
  if (!input || input.length < 12 || input.length > 4096) {
    return { ok: false, message: "Masukkan URL affiliate resmi yang valid (12–4.096 karakter)." };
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
    return { ok: false, message: "Domain tautan tidak cocok dengan marketplace yang dipilih." };
  }
  return { ok: true, url: url.toString(), host: url.hostname.toLowerCase() };
}

module.exports = { MARKETPLACE_HOSTS, validateAffiliateDestination };
