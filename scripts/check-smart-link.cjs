const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateAffiliateDestination } = require("../src/lib/affiliate/smart-link.js");

const valid = [
  "https://shopee.co.id/product/123/456?affiliate_id=11393331057&sub_id=natus",
  "https://s.shopee.co.id/2Lab1wjc0J",
  "https://shp.ee/abc123"
];
for (const url of valid) {
  const result = validateAffiliateDestination(url, "shopee");
  assert.equal(result.ok, true, "valid Shopee affiliate URL is accepted");
  assert.equal(result.url, url, "affiliate URL and tracking parameters remain unchanged");
}
for (const url of [
  "http://shopee.co.id/product/1/2",
  "https://shopee.co.id.evil.com/product/1/2",
  "https://user:pass@shopee.co.id/product/1/2",
  "https://shopee.co.id:8443/product/1/2",
  "https://tokopedia.com/item",
  "not-a-url"
]) {
  assert.equal(validateAffiliateDestination(url, "shopee").ok, false, "unsafe or non-Shopee URL is rejected");
}

const root = path.resolve(__dirname, "..");
const ui = fs.readFileSync(path.join(root, "src/app/app/smart-link/SmartLinkWorkspace.tsx"), "utf8");
const home = fs.readFileSync(path.join(root, "src/app/app/page.tsx"), "utf8");
assert.match(home, /<SmartLinkWorkspace\s*\/>/, "support UI is embedded on workspace home");
assert.match(ui, /validateAffiliateDestination\(destination, "shopee"\)/, "only validated Shopee affiliate links are accepted");
assert.match(ui, /BELANJA SEKARANG/, "popup provides the buy action");
assert.match(ui, /Terima kasih/, "popup includes a thank-you message");
assert.match(ui, /target="_blank" rel="noopener noreferrer"/, "external Shopee link opens safely");
assert.doesNotMatch(ui, /Salin link|Riwayat pengajuan|Status pengajuan|cashback/i, "no copy, history, approval, or cashback controls remain");
console.log("NatusERP support-link regression tests: Shopee-only validation, URL preservation, safe buy popup, and simplified no-cashback UI passed.");
