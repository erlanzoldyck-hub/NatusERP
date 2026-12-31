import assert from "node:assert/strict";
import test from "node:test";
import { generateBlibliAffiliateUrl } from "../src/lib/affiliate/blibli-url.mjs";

const sample = "https://www.blibli.com/p/sabrina-minyak-goreng-pouch-1-l-2-pcs/is--SMT-21613-01461-00001?pickupPointCode=SMT-21613-001&utm_campaign=old&utm_medium=share&utm_source=android";

test("rewrites Blibli UTM values and preserves product path and pickupPointCode", () => {
  const generated = new URL(generateBlibliAffiliateUrl(sample));
  assert.equal(generated.pathname, "/p/sabrina-minyak-goreng-pouch-1-l-2-pcs/is--SMT-21613-01461-00001");
  assert.equal(generated.searchParams.get("pickupPointCode"), "SMT-21613-001");
  assert.equal(generated.searchParams.get("utm_campaign"), "product_share");
  assert.equal(generated.searchParams.get("utm_content"), "-natuserp");
  assert.equal(generated.searchParams.get("utm_medium"), "aff_6a7b694de0bc110921e8e46a");
  assert.equal(generated.searchParams.get("utm_source"), "affiliates");
  assert.equal(generated.searchParams.get("utm_source") === "android", false);
});

test("preserves an existing ds parameter and other non-UTM parameters", () => {
  const input = "https://blibli.com/p/item/is--SKU-1?ds=existing-ds&pickupPointCode=P1&variant=blue&utm_source=old";
  const generated = new URL(generateBlibliAffiliateUrl(input));
  assert.equal(generated.searchParams.get("ds"), "existing-ds");
  assert.equal(generated.searchParams.get("pickupPointCode"), "P1");
  assert.equal(generated.searchParams.get("variant"), "blue");
  assert.equal(generated.searchParams.get("utm_source"), "affiliates");
});

test("preserves repeated non-UTM parameters", () => {
  const generated = new URL(generateBlibliAffiliateUrl("https://www.blibli.com/p/item?tag=a&tag=b"));
  assert.deepEqual(generated.searchParams.getAll("tag"), ["a", "b"]);
});

test("rejects short links with an actionable message", () => {
  assert.throws(() => generateBlibliAffiliateUrl("https://s.blibli.com/abc123"), /expand link tersebut/);
});

test("rejects lookalike or unsupported hosts", () => {
  assert.throws(() => generateBlibliAffiliateUrl("https://evilblibli.com/p/item"), /Domain harus/);
  assert.throws(() => generateBlibliAffiliateUrl("https://m.blibli.com/p/item"), /Domain harus/);
});

test("rejects non-HTTPS URLs", () => {
  assert.throws(() => generateBlibliAffiliateUrl("http://www.blibli.com/p/item"), /HTTPS/);
});
