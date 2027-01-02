import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SalesWorkspace } from "./SalesWorkspace";
import { GuidedTour } from "../GuidedTour";
import { getOrganizationContext } from "../organization-context";
import { selectOrganization } from "../organization-actions";

type Props = { searchParams: Promise<{ from?: string; to?: string; branch?: string }> };
const jakartaDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const validDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export default async function SalesPage({ searchParams }: Props) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.account_type === "employee") redirect("/app/me");
  const { data: tourProgress } = await supabase.from("onboarding_progress").select("status,current_step").eq("user_id", user.id).eq("menu_key", "sales").maybeSingle();

  const { membership, organization, memberships } = await getOrganizationContext(supabase, user.id);
  if (!membership || !organization) redirect("/app");
  if (membership.role === "hr") redirect("/app/absensi");

  const today = jakartaDate(new Date());
  const thirtyDaysAgo = new Date(Date.now() - 29 * 86400000);
  const from = validDate(params.from) ? params.from! : jakartaDate(thirtyDaysAgo);
  const to = validDate(params.to) && params.to! >= from ? params.to! : today;
  const startIso = from + "T00:00:00+07:00";
  const endDate = new Date(to + "T00:00:00+07:00");
  endDate.setDate(endDate.getDate() + 1);
  const endIso = endDate.toISOString();

  const { data: branches, error: branchError } = await supabase.from("branches")
    .select("id,name").eq("organization_id",organization.id).eq("is_active",true).order("name");
  const requestedBranch = params.branch && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.branch) ? params.branch : "";
  const branchId = branches?.some((branch:any)=>branch.id===requestedBranch) ? requestedBranch : branches?.[0]?.id || "";
  const selectedBranchName = branches?.find((branch:any)=>branch.id===branchId)?.name || "";
  const [{ data: products }, { data: sales, error: salesError }] = await Promise.all([
    supabase.from("products").select("id,name,selling_price,unit")
      .eq("organization_id", organization.id).eq("branch_id",branchId).eq("is_active", true).order("name"),
    supabase.from("sales")
      .select("id,receipt_number,total_amount,payment_method,note,sold_at,status,void_reason,sale_items(id,item_name,quantity,unit_price,line_total)")
      .eq("organization_id", organization.id).eq("branch_id",branchId).gte("sold_at", startIso).lt("sold_at", endIso)
      .order("sold_at", { ascending: false }).limit(200)
  ]);

  const records = (sales || []) as any[];
  const totalPeriod = records.reduce((sum, sale) => sum + (sale.status === "void" ? 0 : Number(sale.total_amount || 0)), 0);

  return <main className="shell">
    <header className="topbar sales-topbar">
      <div><div className="brand">Natus<span>ERP</span></div><div className="muted">{organization.name} · Penjualan{selectedBranchName?` · ${selectedBranchName}`:""}</div></div>
      {memberships.length > 1 && <form action={selectOrganization} className="organization-switcher"><label htmlFor="active-organization">Workspace</label><select id="active-organization" name="organization_id" defaultValue={organization.id}>{memberships.map((item: any) => <option key={item.organization_id} value={item.organization_id}>{item.organizations.name}</option>)}</select><button className="btn secondary" type="submit">Ganti</button></form>}
      {branches && branches.length > 1 && <form method="get" className="organization-switcher branch-switcher"><input type="hidden" name="from" value={from}/><input type="hidden" name="to" value={to}/><label htmlFor="active-branch">Cabang</label><select id="active-branch" name="branch" defaultValue={branchId}>{branches.map((branch:any)=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><button className="btn secondary" type="submit">Pilih</button></form>}
      <GuidedTour menuKey="sales" initialStatus={(tourProgress?.status || "not_started") as any} initialStep={tourProgress?.current_step || 0} autoStart={!tourProgress} />
      <Link className="btn secondary" href="/app">← Kembali ke workspace</Link>
    </header>
    <section className="sales-page-heading">
      <span className="eyebrow">MODUL OPERASIONAL</span>
      <h1>Penjualan</h1>
      <p className="muted">Catat transaksi, item terjual, metode pembayaran, dan pantau rekap periode.</p>
    </section>
    {(branchError || !branchId) && <p className="notice-error" role="alert">Cabang aktif belum tersedia. Hubungi Owner/Admin.</p>}
    {salesError && <p className="notice-error" role="alert">Riwayat transaksi belum dapat dimuat. Periksa akses organisasi.</p>}
    <SalesWorkspace organizationId={organization.id} branchId={branchId} products={products || []} sales={records}
      canCreate={["owner","admin","manager","staff"].includes(membership.role)}
      canVoid={["owner","admin","manager"].includes(membership.role)}
      from={from} to={to} totalPeriod={totalPeriod} />
  </main>;
}
