import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { affiliateProfiles } from "@/lib/affiliate/config";
import { SmartLinkWorkspace } from "./SmartLinkWorkspace";

export default async function SmartLinkPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.account_type === "employee") redirect("/app/me");
  const { data: membership } = await supabase.from("organization_members")
    .select("organization_id, organizations(name)")
    .eq("user_id", user.id).eq("status", "active").limit(1).maybeSingle();
  if (!membership) redirect("/app");

  return <main className="shell">
    <header className="topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">Smart Link · {membership.organizations?.[0]?.name || "Workspace"}</div></div>
      <Link className="btn secondary" href="/app">← Kembali ke workspace</Link>
    </header>
    <section className="sales-page-heading">
      <span className="eyebrow">AFFILIATE HUB</span>
      <h1>Smart Link</h1>
      <p className="muted">Satu tempat untuk menyiapkan link affiliate dari marketplace yang kamu gunakan.</p>
    </section>
    <SmartLinkWorkspace organizationId={membership.organization_id} profiles={affiliateProfiles}/>
  </main>;
}
