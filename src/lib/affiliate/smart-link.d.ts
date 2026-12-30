export type SmartLinkMarketplace = "shopee" | "lazada" | "blibli" | "tiktok" | "tokopedia";
export type SmartLinkValidation =
  | { ok: true; url: string; host: string }
  | { ok: false; message: string };
export const MARKETPLACE_HOSTS: Readonly<Record<SmartLinkMarketplace, readonly string[]>>;
export function detectAffiliateMarketplace(rawInput: string): SmartLinkMarketplace | null;
export function validateAffiliateDestination(rawInput: string, marketplace: SmartLinkMarketplace): SmartLinkValidation;
