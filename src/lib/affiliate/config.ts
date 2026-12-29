export const affiliateProfiles = {
  shopee: { affiliateId: "11393331057", status: "link_format_verified" },
  lazada: { affiliateId: "493630302", status: "official_generator_required" },
  blibli: { affiliateId: "6a7b694de0bc110921e8e46a", status: "official_link_required" },
  tiktok: { affiliateId: "7719901176270963732", status: "creator_authorization_required" },
  tokopedia: { affiliateId: "7719901176270963732", status: "format_verification_required" }
} as const;

export type AffiliateProvider = keyof typeof affiliateProfiles;

export const affiliateProviderLabels: Record<AffiliateProvider, string> = {
  shopee: "Shopee",
  lazada: "Lazada",
  blibli: "Blibli",
  tiktok: "TikTok Shop",
  tokopedia: "Tokopedia"
};
