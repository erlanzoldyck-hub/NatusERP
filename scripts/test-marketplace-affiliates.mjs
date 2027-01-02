import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { generateBlibliAffiliateUrl, BLIBLI_AFFILIATE_ID } from "../src/lib/affiliate/blibli-url.mjs";
import { generateLazadaAffiliateUrl, LAZADA_AFFILIATE_ID } from "../src/lib/affiliate/lazada-url.mjs";
import { looksLikeAffiliateLink } from "../src/lib/affiliate/affiliate-detection.mjs";

const member = "65959ef4-3e56-4bb1-a833-9ea2912c6ce6";

test("Blibli uses fixed master ID, NatusERP campaign and member token", () => {
  const input = "https://www.blibli.com/p/travel-adaptor-45w-w-o-cable/is--SAO-60034-02868-00001?pickupPointCode=SAO-1&utm_source=old&utm_medium=old";
  const output = new URL(generateBlibliAffiliateUrl(input, member));
  assert.equal(BLIBLI_AFFILIATE_ID, "6a7b694de0bc110921e8e46a");
  assert.equal(output.searchParams.get("utm_campaign"), "product_share");
  assert.equal(output.searchParams.get("utm_medium"), "aff_6a7b694de0bc110921e8e46a");
  assert.equal(output.searchParams.get("utm_source"), "affiliates");
  assert.equal(output.searchParams.get("utm_content"), "-65959ef43e564bb1-NatusERP");
  assert.equal(output.searchParams.get("pickupPointCode"), "SAO-1");
  assert.match(output.pathname, /is--SAO-60034-02868-00001$/);
  assert.equal(output.searchParams.get("utm_source"), "affiliates");
});

test("Blibli rejects shortlinks, spoofed hosts, non-product pages and non-HTTPS", () => {
  assert.throws(() => generateBlibliAffiliateUrl("https://s.blibli.com/abc123", member), /Domain harus/);
  assert.throws(() => generateBlibliAffiliateUrl("https://blibli.com.evil.test/p/item/is--123", member), /Domain harus/);
  assert.throws(() => generateBlibliAffiliateUrl("https://www.blibli.com/search?q=x", member), /URL produk/);
  assert.throws(() => generateBlibliAffiliateUrl("http://www.blibli.com/p/item/is--123", member), /HTTPS/);
});

test("Lazada uses the fixed account and overwrites tracking values with NatusERP values", () => {
  const input = "https://www.lazada.co.id/products/item-i580688873-s822176821.html?t=p-idIVhZ-stdlkT&from_affiliate=0&sub_aff_id=wrong&sub_id1=wrong&sub_id2=wrong";
  const output = new URL(generateLazadaAffiliateUrl(input, member));
  assert.equal(LAZADA_AFFILIATE_ID, "493630302");
  assert.equal(output.searchParams.get("from_affiliate"), "1");
  assert.equal(output.searchParams.get("sub_aff_id"), "493630302");
  assert.equal(output.searchParams.get("sub_id1"), "NatusERP");
  assert.equal(output.searchParams.get("sub_id2"), "65959EF43E564BB1");
  assert.equal(output.searchParams.get("t"), "p-idIVhZ-stdlkT");
});

test("Lazada rejects unsupported domains, paths, credentials and non-HTTPS", () => {
  assert.throws(() => generateLazadaAffiliateUrl("https://lazada.co.id.evil.test/products/a.html", member), /Domain harus/);
  assert.throws(() => generateLazadaAffiliateUrl("https://lazada.co.id/search?q=a", member), /halaman produk/);
  assert.throws(() => generateLazadaAffiliateUrl("http://lazada.co.id/products/a.html", member), /HTTPS/);
  assert.throws(() => generateLazadaAffiliateUrl("https://user:pass@lazada.co.id/products/a.html", member), /kredensial/);
});

test("marketplace intake exposes all three approved brands and known short-link hosts", async () => {
  const accounts = await readFile(new URL("../src/lib/affiliate/accounts.ts", import.meta.url), "utf8");
  const route = await readFile(new URL("../src/app/api/affiliate/recognize/route.ts", import.meta.url), "utf8");
  const ui = await readFile(new URL("../src/app/app/AffiliateLinkBox.tsx", import.meta.url), "utf8");
  for (const host of ["s.shopee.co.id", "shope.ee", "s.blibli.com", "s.lazada.co.id"]) assert.ok(accounts.includes(host), host);
  for (const generator of ["generateShopeeAffiliateUrl", "generateBlibliAffiliateUrl", "generateLazadaAffiliateUrl"]) assert.ok(route.includes(generator), generator);
  assert.match(ui, /Shopee, Blibli, atau Lazada/);
});

test("Lazada shortlink expansion uses manual redirects and an explicit host allowlist", async () => {
  const route = await readFile(new URL("../src/app/api/affiliate/recognize/route.ts", import.meta.url), "utf8");
  const lazada = route.slice(route.indexOf('if(result.marketplace==="lazada"'), route.indexOf("  return NextResponse.json({", route.indexOf('if(result.marketplace==="lazada"')));
  assert.ok(lazada.includes('redirect:"manual"'));
  assert.ok(lazada.includes('"s.lazada.co.id","lazada.co.id","www.lazada.co.id"'));
});

test("Shopee resolver accepts app-share slug URLs and canonical product paths", async () => {
  const route = await readFile(new URL("../src/app/api/affiliate/recognize/route.ts", import.meta.url), "utf8");
  assert.ok(route.includes(String.raw`/-i\.`));
  assert.ok(route.includes("(?:product|opaanlp)"));
});

test("Blibli shortlink resolver only accepts product paths on Blibli hosts", async () => {
  const route = await readFile(new URL("../src/app/api/affiliate/recognize/route.ts", import.meta.url), "utf8");
  const resolver = route.slice(route.indexOf("async function expandBlibliShortLink"), route.indexOf("export async function POST"));
  assert.ok(resolver.includes('input.hostname.toLowerCase()!=="s.blibli.com"'));
  assert.ok(resolver.includes('redirect:"manual"'));
  assert.ok(resolver.includes("test(current.pathname)"));
  assert.ok(resolver.includes("test(finalUrl.pathname)"));
});


test("affiliate recognition is idempotent for NatusERP Shopee, Blibli and Lazada links", () => {
  const blibli = new URL(generateBlibliAffiliateUrl(
    "https://www.blibli.com/p/item/is--SAO-60034-02868-00001",
    member
  ));
  const lazada = new URL(generateLazadaAffiliateUrl(
    "https://www.lazada.co.id/products/item-i580688873-s822176821.html",
    member
  ));
  const shopee = new URL("https://s.shopee.co.id/an_redir?affiliate_id=11393331057&sub_id=NatusERP-65959EF43E564BB1---");
  assert.equal(looksLikeAffiliateLink("Blibli", blibli), true);
  assert.equal(looksLikeAffiliateLink("Lazada", lazada), true);
  assert.equal(looksLikeAffiliateLink("Shopee", shopee), true);

  blibli.searchParams.set("utm_medium", "aff_other");
  lazada.searchParams.set("sub_aff_id", "wrong");
  assert.equal(looksLikeAffiliateLink("Blibli", blibli), false);
  assert.equal(looksLikeAffiliateLink("Lazada", lazada), false);
});
