const AFFILIATE_PARAMS = {
  utm_campaign: "product_share",
  utm_content: "-natuserp",
  utm_medium: "aff_6a7b694de0bc110921e8e46a",
  utm_source: "affiliates",
};

export function generateBlibliAffiliateUrl(input) {
  if (typeof input !== "string" || input.trim().length < 8 || input.length > 4096) {
    throw new Error("Tempel URL produk Blibli yang valid.");
  }

  let url;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("URL tidak valid. Tempel URL produk Blibli lengkap yang diawali https://.");
  }

  if (url.protocol !== "https:") {
    throw new Error("URL Blibli harus menggunakan HTTPS.");
  }
  if (url.username || url.password) {
    throw new Error("URL dengan kredensial tidak diizinkan.");
  }

  const hostname = url.hostname.toLowerCase();
  if (hostname === "s.blibli.com") {
    throw new Error("Link pendek Blibli belum bisa dibuat otomatis. Buka/expand link tersebut lalu tempel URL produk Blibli lengkap.");
  }
  if (hostname !== "blibli.com" && hostname !== "www.blibli.com") {
    throw new Error("Domain harus blibli.com atau www.blibli.com.");
  }

  // Keep every non-UTM product parameter (including ds and pickupPointCode),
  // while replacing the old share/tracking UTM values with the account values.
  const params = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) {
    if (!key.toLowerCase().startsWith("utm_")) params.append(key, value);
  }
  for (const [key, value] of Object.entries(AFFILIATE_PARAMS)) {
    params.set(key, value);
  }

  url.search = params.toString();
  return url.toString();
}
