import { NextResponse } from "next/server";

const ALLOWED_HOSTS: Record<string, string[]> = {
  shopee: ["shopee.co.id", "s.shopee.co.id", "shp.ee", "id.shp.ee", "shope.ee"],
  lazada: ["lazada.co.id", "s.lazada.co.id", "lazada.com", "lzd.co"],
  blibli: ["blibli.com", "blib.li", "blibli.onelink.me"],
  tiktok: ["tiktok.com", "www.tiktok.com", "shop.tiktok.com", "vt.tiktok.com", "vm.tiktok.com"],
  tokopedia: ["tokopedia.com", "www.tokopedia.com", "tokopedia.link", "vt.tokopedia.com", "tk.tokopedia.com"]
};

function safeDestination(raw: string, marketplace: string): URL | null {
  try {
    const destination = new URL(raw);
    const allowed = ALLOWED_HOSTS[marketplace] || [];
    if (destination.protocol !== "https:" || destination.username || destination.password || destination.port) return null;
    if (!allowed.includes(destination.hostname.toLowerCase())) return null;
    return destination;
  } catch {
    return null;
  }
}

async function handle(request: Request, token: string) {
  if (!/^nt_[a-f0-9]{32}$/.test(token)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return NextResponse.json({ error: "Tracking service unavailable" }, { status: 502 });

  let response: Response;
  try {
    response = await fetch(new URL("/rest/v1/rpc/resolve_affiliate_smart_link", supabaseUrl), {
      method: "POST",
      headers: {
        apikey: publishableKey,
        "x-natus-token": token,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        p_tracking_token: token,
        p_user_agent: request.headers.get("user-agent") || "",
        p_referer: request.headers.get("referer") || ""
      }),
      cache: "no-store"
    });
  } catch {
    return NextResponse.json({ error: "Tracking service unavailable" }, { status: 502 });
  }
  if (!response.ok) return NextResponse.json({ error: "Tracking service unavailable" }, { status: 502 });
  const rows = await response.json().catch(() => []);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return NextResponse.json({ error: "Link not found or expired" }, { status: 404 });
  const destination = safeDestination(String(row.destination_url || ""), String(row.marketplace || ""));
  if (!destination) return NextResponse.json({ error: "Destination rejected by safety policy" }, { status: 400 });

  return new Response(null, {
    status: 302,
    headers: {
      location: destination.toString(),
      "cache-control": "no-store, max-age=0",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff"
    }
  });
}

type RouteContext = { params: Promise<{ token: string }> };
export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  return handle(request, token);
}
export async function HEAD(request: Request, context: RouteContext) {
  const { token } = await context.params;
  return handle(request, token);
}
