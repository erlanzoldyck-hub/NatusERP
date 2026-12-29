export type SmartLinkResult =
  | { status: "invalid" | "unsupported" | "conflict"; message: string }
  | { status: "official_required"; platform: string; platformLabel?: string; message: string }
  | { status: "already_affiliate" | "generated"; platform: string; url: string; message: string };
export const AFFILIATE_IDS: Readonly<Record<string, string>>;
export const MARKETPLACES: ReadonlyArray<{ key: string; label: string; domains: string[]; mode: string }>;
export function detectMarketplace(hostname: string): { key: string; label: string; domains: string[]; mode: string } | null;
export function buildSmartLink(rawInput: string, clickId: string): SmartLinkResult;
