import assert from "node:assert/strict";
import test from "node:test";
import { generateBlibliAffiliateUrl } from "../src/lib/affiliate/blibli-url.mjs";
import { generateShopeeAffiliateUrl } from "../src/lib/affiliate/shopee-url.mjs";

const sample = "https://www.blibli.com/p/sabrina-minyak-goreng-pouch-1-l-2-pcs/is--SMT-21613-01461-00001?pickupPointCode=SMT-21613-001&utm_campaign=old&utm_medium=share&utm_source=android";

test("normalizes Blibli variant share URL to the clean product slug and rewrites affiliate UTM", () => {
  const generated = new URL(generateBlibliAffiliateUrl(sample));
  assert.equal(generated.pathname, "/p/sabrina-minyak-goreng-pouch-1-l");
  assert.equal(generated.searchParams.has("pickupPointCode"), false);
  assert.equal(generated.searchParams.get("utm_campaign"), "product_share");
  assert.equal(generated.searchParams.get("utm_content"), "-natuserp");
  assert.equal(generated.searchParams.get("utm_medium"), "aff_6a7b694de0bc110921e8e46a");
  assert.equal(generated.searchParams.get("utm_source"), "affiliates");
  assert.equal(generated.searchParams.get("utm_source") === "android", false);
});

test("removes legacy location, variant, and tracking query parameters", () => {
  const input = "https://blibli.com/p/item/is--SKU-1?ds=existing-ds&pickupPointCode=P1&variant=blue&utm_source=old";
  const generated = new URL(generateBlibliAffiliateUrl(input));
  assert.equal(generated.pathname, "/p/item");
  assert.equal(generated.searchParams.has("ds"), false);
  assert.equal(generated.searchParams.has("pickupPointCode"), false);
  assert.equal(generated.searchParams.has("variant"), false);
  assert.equal(generated.searchParams.get("utm_source"), "affiliates");
});

test("removes old repeated query parameters from clean product links", () => {
  const generated = new URL(generateBlibliAffiliateUrl("https://www.blibli.com/p/item?tag=a&tag=b"));
  assert.deepEqual(generated.searchParams.getAll("tag"), []);
  assert.equal(generated.searchParams.get("utm_source"), "affiliates");
});

test("rejects Blibli short links with an actionable message", () => {
  assert.throws(() => generateBlibliAffiliateUrl("https://s.blibli.com/abc123"), /expand link tersebut/);
});

test("rejects lookalike or unsupported Blibli hosts", () => {
  assert.throws(() => generateBlibliAffiliateUrl("https://evilblibli.com/p/item"), /Domain harus/);
  assert.throws(() => generateBlibliAffiliateUrl("https://m.blibli.com/p/item"), /Domain harus/);
});

test("rejects non-HTTPS Blibli URLs", () => {
  assert.throws(() => generateBlibliAffiliateUrl("http://www.blibli.com/p/item"), /HTTPS/);
});

const shopeeInput = "https://shopee.co.id/product/70376683/2741917534?d_id=74cea&uls_trackid=57gi34is03cl&utm_content=old";

test("generates official Shopee an_redir wrapper with encoded origin URL and affiliate ID", () => {
  const generated = generateShopeeAffiliateUrl(shopeeInput, "member-uid-123");
  assert.ok(generated.startsWith("https://s.shopee.co.id/an_redir?origin_link="));
  assert.ok(generated.includes("?&affiliate_id=11393331057&sub_id="));
  const originEncoded = generated.match(/origin_link=([^?]+)\?&affiliate_id=/)?.[1];
  assert.equal(decodeURIComponent(originEncoded), shopeeInput);
  const subIdEncoded = generated.split("&sub_id=")[1];
  const subId = decodeURIComponent(subIdEncoded);
  const subIdParts = subId.split("-");
  assert.equal(subIdParts.length, 5);
  assert.equal(subIdParts[0], "NATUSERP");
  assert.match(subIdParts[1], /^[a-f0-9]{20}$/);
  assert.equal(subIdParts[2], "WEB");
  assert.equal(subIdParts[3], "memberuid123");
  assert.equal(subIdParts[4], "SMARTLINK");
  assert.equal(generated.includes("uls_trackid="), false);
  assert.equal(generated.includes("utm_term="), false);
});

test("Shopee UID is mandatory and cannot be blank", () => {
  assert.throws(() => generateShopeeAffiliateUrl(shopeeInput, ""), /Identitas member/);
});

test("Shopee generator rejects non-product paths and unsupported hosts", () => {
  assert.throws(() => generateShopeeAffiliateUrl("https://shopee.co.id/search?keyword=phone", "member-1"), /URL produk Shopee lengkap/);
  assert.throws(() => generateShopeeAffiliateUrl("https://evil-shopee.co.id/product/1/2", "member-1"), /Domain harus/);
});
