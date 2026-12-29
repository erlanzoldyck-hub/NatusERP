const assert = require("node:assert/strict");
const { buildSmartLink, AFFILIATE_IDS } = require("../src/lib/affiliate/smart-link.js");

const generated = buildSmartLink("https://shopee.co.id/product/123/456?campaign=test", "abc123456789");
assert.equal(generated.status, "generated");
const out = new URL(generated.url);
assert.equal(out.hostname, "s.shopee.co.id");
assert.equal(out.searchParams.get("affiliate_id"), "11393331057");
assert.equal(out.searchParams.get("origin_link"), "https://shopee.co.id/product/123/456?campaign=test");
assert.equal(out.searchParams.get("sub_id").split("-").length, 5);

assert.equal(buildSmartLink("http://shopee.co.id/product/1/2", "abc123456789").status, "invalid");
assert.equal(buildSmartLink("https://shopee.co.id.evil.com/product/1/2", "abc123456789").status, "unsupported");
assert.equal(buildSmartLink("https://shopee.co.id/product/1/2?affiliate_id=999", "abc123456789").status, "conflict");
assert.equal(buildSmartLink("https://lazada.co.id/products/item.html", "abc123456789").status, "official_required");
assert.equal(buildSmartLink("https://blibli.com/p/item", "abc123456789").status, "official_required");
assert.equal(buildSmartLink("https://www.tiktok.com/shop/pdp/1", "abc123456789").status, "official_required");
assert.equal(buildSmartLink("https://www.tokopedia.com/store/item", "abc123456789").status, "official_required");
assert.equal(buildSmartLink("https://shope.ee/short-code", "abc123456789").status, "official_required");
assert.equal(buildSmartLink("https://shopee.co.id/product/1/2?affiliate_id=" + AFFILIATE_IDS.shopee, "abc123456789").status, "already_affiliate");
console.log("Smart Link tests: 14 passed.");
