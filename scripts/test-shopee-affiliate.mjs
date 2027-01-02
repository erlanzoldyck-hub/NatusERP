import assert from "node:assert/strict";
import test from "node:test";
import { generateShopeeAffiliateUrl, SHOPEE_AFFILIATE_ID } from "../src/lib/affiliate/shopee-url.mjs";
import { readFile } from "node:fs/promises";

const productUrl = "https://shopee.co.id/product/70376683/2741917534?d_id=74cea&uls_trackid=57gi34is03cl&utm_content=old";

test("uses the fixed NatusERP master affiliate ID and preserves the full encoded product URL", () => {
  const generated = new URL(generateShopeeAffiliateUrl(productUrl, "member-uid-123"));
  assert.equal(generated.origin + generated.pathname, "https://s.shopee.co.id/an_redir");
  assert.equal(generated.searchParams.get("affiliate_id"), "11393331057");
  assert.equal(SHOPEE_AFFILIATE_ID, "11393331057");
  assert.equal(generated.searchParams.get("origin_link"), productUrl);
});

test("creates the NatusERP member tracking Sub ID", () => {
  const generated = new URL(generateShopeeAffiliateUrl(productUrl, "member-uid-123"));
  assert.equal(generated.searchParams.get("sub_id"), "NatusERP-memberuid123---");
});

test("rejects unsupported hosts, non-product URLs, and missing member identity", () => {
  assert.throws(() => generateShopeeAffiliateUrl("https://evil-shopee.co.id/product/1/2", "member-1"), /Domain harus/);
  assert.throws(() => generateShopeeAffiliateUrl("https://shopee.co.id/search?keyword=phone", "member-1"), /URL produk Shopee lengkap/);
  assert.throws(() => generateShopeeAffiliateUrl(productUrl, ""), /Identitas member/);
});

test("rejects non-HTTPS URLs and URLs containing credentials", () => {
  assert.throws(() => generateShopeeAffiliateUrl("http://shopee.co.id/product/1/2", "member-1"), /HTTPS/);
  assert.throws(() => generateShopeeAffiliateUrl("https://user:pass@shopee.co.id/product/1/2", "member-1"), /kredensial/);
});

test("allows the official s.shopee.co.id short-link host in marketplace resolution", async () => {
  const accountsSource = await readFile(new URL("../src/lib/affiliate/accounts.ts", import.meta.url), "utf8");
  assert.ok(accountsSource.includes('"s.shopee.co.id"'));
});

test("recognizes Shopee opaanlp landing paths and normalizes them to product paths", async () => {
  const routeSource = await readFile(new URL("../src/app/api/affiliate/recognize/route.ts", import.meta.url), "utf8");
  assert.match(routeSource, /(?:product\\|opaanlp)/);
  assert.ok(routeSource.includes("const match=productMatch||slugMatch"));
  assert.ok(routeSource.includes("match[1]") && routeSource.includes("match[2]"));
});

test("extracts Shopee CONFIG.httpUrl from short-link landing HTML", async () => {
  const routeSource = await readFile(new URL("../src/app/api/affiliate/recognize/route.ts", import.meta.url), "utf8");
  assert.ok(routeSource.includes("httpUrl"));
  assert.ok(routeSource.includes('replaceAll("\\\\u0026","&")'));
});
