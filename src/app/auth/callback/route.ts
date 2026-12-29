import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/app";
  try {
    const base = new URL("https://natuserp.invalid");
    const target = new URL(value, base);
    if (target.origin !== base.origin) return "/app";
    return target.pathname + target.search + target.hash;
  } catch {
    return "/app";
  }
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(nextPath, request.url));
  }
  return NextResponse.redirect(new URL("/login?error=Link%20konfirmasi%20tidak%20valid%20atau%20kedaluwarsa", request.url));
}
