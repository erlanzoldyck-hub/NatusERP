import { BLIBLI_AFFILIATE_ID } from "./blibli-url.mjs";
import { LAZADA_AFFILIATE_ID } from "./lazada-url.mjs";

export function looksLikeAffiliateLink(marketplace, url) {
  if (!(url instanceof URL)) return false;
  if (marketplace === "Shopee") {
    const directAffiliate =
      (url.searchParams.get("mmp_pid") === "an_11393331057" ||
        url.searchParams.get("utm_source") === "an_11393331057" ||
        url.searchParams.get("affiliate_id") === "11393331057") &&
      (url.searchParams.get("utm_medium") === "affiliates" || url.searchParams.has("affiliate_id"));
    const officialRedirect =
      (url.hostname === "s.shopee.co.id" || url.hostname === "shope.ee") &&
      url.pathname === "/an_redir" &&
      url.searchParams.get("affiliate_id") === "11393331057" &&
      Boolean(url.searchParams.get("sub_id"));
    return directAffiliate || officialRedirect;
  }
  if (marketplace === "Blibli") {
    return url.searchParams.get("utm_source") === "affiliates" &&
      url.searchParams.get("utm_medium") === `aff_${BLIBLI_AFFILIATE_ID}` &&
      /^-[a-z0-9]{16}-NatusERP$/.test(url.searchParams.get("utm_content") || "");
  }
  if (marketplace === "Lazada") {
    return url.searchParams.get("from_affiliate") === "1" &&
      url.searchParams.get("sub_aff_id") === LAZADA_AFFILIATE_ID &&
      url.searchParams.get("sub_id1") === "NatusERP" &&
      /^[A-Z0-9]{16}$/.test(url.searchParams.get("sub_id2") || "");
  }
  return false;
}
