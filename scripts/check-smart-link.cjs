const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateAffiliateDestination, detectAffiliateMarketplace, MARKETPLACE_HOSTS } = require("../src/lib/affiliate/smart-link.js");

const tokopediaRakitLabs = "https://www.tokopedia.com/salomon-indonesia/salomon-xt-6-gore-tex-unisex-trial-running-shoes-sepatu-lari-sports-sneakers-hiking-shoes-l45416900-1736804708527277554?share_id=9nx1tpsuizte&utm_campaign=pdp-9nx1tpsuizte-103666348032-7719901176270963732&utm_medium=share&utm_source=NatusERP";
const valid = {
  shopee: "https://shopee.co.id/product/123/456?affiliate_id=11393331057&sub_id=natus-test",
  lazada: "https://s.lazada.co.id/s.abc123?affiliateOfferId=493630302",
  blibli: "https://blibli.com/p/item?aff_id=6a7b694de0bc110921e8e46a",
  tiktok: "https://vt.tokopedia.com/t/ZS9mDjEkoPd3j-0VDRq/",
  tokopedia: tokopediaRakitLabs
};
for (const [marketplace, url] of Object.entries(valid)) {
  const result = validateAffiliateDestination(url, marketplace);
  assert.equal(result.ok, true, marketplace + " official URL accepted");
  assert.equal(result.url, url, marketplace + " original URL preserved");
}
assert.equal(detectAffiliateMarketplace("https://vt.tokopedia.com/t/ZS9mDjEkoPd3j-0VDRq/"), "tiktok");
assert.equal(detectAffiliateMarketplace("https://shop-id.tokopedia.com/view/product/1738380817650451954"), "tiktok");
assert.equal(detectAffiliateMarketplace("https://tk.tokopedia.com/ZSth25Gpo/"), "tokopedia");
assert.equal(detectAffiliateMarketplace(tokopediaRakitLabs), "tokopedia");
const parsedTokopedia = new URL(tokopediaRakitLabs);
assert.equal(parsedTokopedia.pathname.endsWith("1736804708527277554"), true, "Tokopedia product id preserved");
assert.equal(parsedTokopedia.searchParams.get("share_id"), "9nx1tpsuizte");
assert.equal(parsedTokopedia.searchParams.get("utm_medium"), "share");
assert.equal(parsedTokopedia.searchParams.get("utm_source"), "NatusERP");
assert.match(parsedTokopedia.searchParams.get("utm_campaign") || "", /7719901176270963732$/, "Rakit Labs candidate id remains in campaign");
const verbatimUrl = "https://WWW.TOKOPEDIA.COM/item/%2fdetail?x=%2f&share_id=CaseSensitive#variant";
const verbatimResult = validateAffiliateDestination(verbatimUrl, "tokopedia");
assert.equal(verbatimResult.ok, true, "valid mixed-case host and encoded destination accepted");
assert.equal(verbatimResult.url, verbatimUrl, "destination URL bytes, query casing, escapes, and fragment are preserved");
assert.equal(detectAffiliateMarketplace("https://unknown.example/item"), null);
assert.equal(Object.keys(MARKETPLACE_HOSTS).length, 5);
assert.equal(validateAffiliateDestination("http://shopee.co.id/product/1/2", "shopee").ok, false);
assert.equal(validateAffiliateDestination("https://shopee.co.id.evil.com/product/1/2", "shopee").ok, false);
assert.equal(validateAffiliateDestination("https://user:pass@shopee.co.id/product/1/2", "shopee").ok, false);
assert.equal(validateAffiliateDestination("https://shopee.co.id:8443/product/1/2", "shopee").ok, false);
assert.equal(validateAffiliateDestination("https://tokopedia.com/item", "tiktok").ok, false);
assert.equal(validateAffiliateDestination("https://vt.tokopedia.com/short", "tokopedia").ok, false);
assert.equal(validateAffiliateDestination("not-a-url", "shopee").ok, false);
assert.equal(validateAffiliateDestination("https://shopee.co.id/product/1/2", "unknown").ok, false);

const root = path.resolve(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261230235900_affiliate_smart_link_router.sql"), "utf8");
const route = fs.readFileSync(path.join(root, "src/app/r/[token]/route.ts"), "utf8");
const action = fs.readFileSync(path.join(root, "src/app/app/smart-link/actions.ts"), "utf8");
const workspace = fs.readFileSync(path.join(root, "src/app/app/smart-link/SmartLinkWorkspace.tsx"), "utf8");
assert.match(migration, /tracking_token text not null unique default \('nt_' \|\| encode\(gen_random_bytes\(16\),'hex'\)\)/);
assert.match(migration, /x-natus-token/);
assert.match(migration, /shop-id\.tokopedia\.com/);
assert.match(migration, /vt\.tokopedia\.com/);
assert.match(migration, /click_count=l\.click_count\+1/);
assert.match(migration, /revoke all on public\.affiliate_smart_links from anon/i, "anonymous direct table writes are revoked");
assert.match(migration, /resolve_affiliate_smart_link[\s\S]*?security definer/i, "anonymous click logging is restricted to the guarded RPC");
const createRpc = migration.split(/create or replace function public\.create_affiliate_smart_link\(/i)[1]?.split(/create or replace function public\.resolve_affiliate_smart_link\(/i)[0] || "";
assert.match(createRpc, /returns table\(tracking_token text\)[\s\S]*?security definer/i, "Smart Link creation RPC uses SECURITY DEFINER");
assert.match(createRpc, /auth\.uid\(\) is null[\s\S]*?private\.is_org_member\(p_organization_id\)/i, "Smart Link creation RPC checks authenticated organization membership");
assert.match(route, /resolve_affiliate_smart_link/);
assert.match(route, /status: 302/);
assert.match(route, /location:\s*String\(row\.destination_url\)/, "redirect uses the exact validated original URL");
assert.match(route, /safeDestination\(String\(row\.destination_url/);
assert.match(route, /shop-id\.tokopedia\.com/);
assert.match(route, /referrer-policy/);
assert.match(action, /user\.app_metadata\?\.account_type === "employee"/);
assert.match(action, /create_affiliate_smart_link/);
assert.doesNotMatch(action, /commission_split|member_percent|platform_percent/i);
assert.match(workspace, /detectAffiliateMarketplace/);
assert.match(workspace, /Marketplace terdeteksi/);
assert.match(workspace, /createAffiliateSmartLink/);
assert.match(workspace, /Lanjut belanja di/);
assert.match(workspace, /Belanja Sekarang/);
assert.match(workspace, /Salin Smart Link/);
assert.match(workspace, /hanya menghitung klik link/);
assert.match(workspace, /Tidak ada sistem cashback/);
assert.doesNotMatch(workspace, /Bantu pengembangan aplikasi|Ajukan/);
console.log("Smart Link regression tests: marketplace auto-detection, tenant-safe token creation, buy confirmation dialog, and no-cashback boundary checks passed.");

const manifest = JSON.parse(fs.readFileSync(path.join(root, "public/manifest.json"), "utf8"));
const serviceWorker = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
const serviceWorkerClient = fs.readFileSync(path.join(root, "src/app/ServiceWorker.tsx"), "utf8");
const layout = fs.readFileSync(path.join(root, "src/app/layout.tsx"), "utf8");
assert.equal(manifest.name, "NatusERP", "PWA manifest uses the product name");
assert.equal(manifest.start_url, "/app", "PWA launches into the app workspace");
assert.equal(manifest.scope, "/", "PWA scope covers the app routes");
for (const icon of manifest.icons) {
  assert.ok(icon.src.startsWith("/icons/"), "PWA icon is served from the same origin");
  assert.ok(icon.sizes && icon.type, "PWA icon declares size and MIME type");
}
assert.match(layout, /manifest:\s*"\/manifest\.json"/, "Next metadata points to the existing public manifest");
assert.doesNotMatch(serviceWorker, /manifest\.webmanifest/, "Service Worker does not precache an unverified manifest endpoint");
assert.match(serviceWorker, /Promise\.allSettled\(SHELL\.map\(url => cache\.add\(url\)\)\)/, "one missing optional shell asset cannot abort Service Worker installation");
assert.match(serviceWorker, /caches\.match\("\/login"\)/, "offline navigation attempts the cached login page");
assert.match(serviceWorker, /status:\s*503/, "offline navigation has an explicit fallback response");
assert.match(serviceWorkerClient, /window\.isSecureContext/, "Service Worker registration is limited to secure contexts");
assert.match(serviceWorkerClient, /register\("\/sw\.js", \{ scope: "\/", updateViaCache: "none" \}\)/, "client registers the root-scoped worker without stale script cache");
console.log("PWA regression checks: manifest, icon declarations, Service Worker install resilience and offline fallback passed.");


const blibliShortLinks = [
  "https://s.blibli.com/abc123",
  "https://blib.li/abc123",
  "https://blibli.onelink.me/abc123"
];
for (const url of blibliShortLinks) {
  assert.equal(detectAffiliateMarketplace(url), "blibli", "Blibli short link auto-detected");
  const result = validateAffiliateDestination(url, "blibli");
  assert.equal(result.ok, true, "Blibli short link accepted");
  assert.equal(result.url, url, "Blibli short link preserved exactly");
}
const css = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");
assert.match(css, /\.smart-link-dialog-backdrop\{[\s\S]*?background:rgba\(8,18,13,\.76\)/, "Smart Link backdrop is dark enough without blur");
assert.match(css, /\.smart-link-dialog\{[\s\S]*?background-color:#fff!important[\s\S]*?color:#14241f!important/, "Light modal surface and text have explicit high contrast");
assert.match(css, /:root\[data-theme="dark"\] \.smart-link-dialog\{[\s\S]*?background-color:#17251e!important/, "Dark modal surface remains explicitly opaque");
assert.match(css, /max-height:calc\(100dvh - 24px\)/, "Smart Link modal stays inside the mobile viewport");
assert.match(route, /location:\s*String\(row\.destination_url\)/, "Buy action redirects to the stored original marketplace URL without rewriting it");
console.log("Smart Link UI and Blibli regression checks: contrast, mobile viewport, short-link preservation, and original destination redirect passed.");
