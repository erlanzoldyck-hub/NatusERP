const AFFILIATE_PARAMS = {
  utm_campaign: "product_share",
  utm_content: "-natuserp",
  utm_medium: "aff_6a7b694de0bc110921e8e46a",
  utm_source: "affiliates",
};

function normalizeBlibliProductPath(pathname) {
  const match = pathname.match(/^\/p\/([^/]+)(?:\/(?:is|ps)--[^/]+)?\/?$/i);
  if (!match) return pathname;

  // Variant/product SKU paths are reduced to the product's clean slug.
  // Blibli share slugs may append a pack suffix such as "-2-pcs".
  const slug = match[1].replace(/-\d+-pcs?$/i, "");
  return slug ? `/p/${slug}` : pathname;
}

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

  url.pathname = normalizeBlibliProductPath(url.pathname);

  // Build a clean product URL: discard share/location/variant query parameters
  // and attach only NatusERP's configured affiliate attribution parameters.
  const params = new URLSearchParams(AFFILIATE_PARAMS);
  url.search = params.toString();
  url.hash = "";
  return url.toString();
}
