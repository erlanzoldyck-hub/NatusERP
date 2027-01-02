import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StockWorkspace } from "./StockWorkspace";
import { GuidedTour } from "../GuidedTour";
import { getOrganizationContext } from "../organization-context";
import { selectOrganization } from "../organization-actions";
type Props={searchParams:Promise<{branch?:string}>};
export default async function StockPage({searchParams}:Props){
 const params=await searchParams;
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login"); if(user.app_metadata?.account_type==="employee") redirect("/app/me");
 const {membership:member,organization:org,memberships}=await getOrganizationContext(supabase,user.id);
 const {data:tourProgress}=await supabase.from("onboarding_progress").select("status,current_step").eq("user_id",user.id).eq("menu_key","stock").maybeSingle();
 if(!org||!member) redirect("/app");
 if(member.role==="hr") redirect("/app/absensi");
 const {data:branches,error:branchError}=await supabase.from("branches").select("id,name").eq("organization_id",org.id).eq("is_active",true).order("name");
 const requestedBranch=params.branch&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.branch)?params.branch:"";
 const branchId=branches?.some((branch:any)=>branch.id===requestedBranch)?requestedBranch:branches?.[0]?.id||"";
 const selectedBranchName=branches?.find((branch:any)=>branch.id===branchId)?.name||"";
 const [{data:products,error},{data:movements}]=await Promise.all([
  supabase.from("products").select("id,sku,name,unit,purchase_price,selling_price,stock_qty,min_stock_qty,is_active").eq("organization_id",org.id).eq("branch_id",branchId).order("name"),
  supabase.from("stock_movements").select("id,product_id,movement_type,quantity,note,occurred_at,products(name)").eq("organization_id",org.id).eq("branch_id",branchId).order("occurred_at",{ascending:false}).limit(100)
 ]);
 return <main className="shell"><header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">{org.name} · Stok{selectedBranchName?` · ${selectedBranchName}`:""}</div></div>{memberships.length>1&&<form action={selectOrganization} className="organization-switcher"><label htmlFor="active-organization">Workspace</label><select id="active-organization" name="organization_id" defaultValue={org.id}>{memberships.map((item:any)=><option key={item.organization_id} value={item.organization_id}>{item.organizations.name}</option>)}</select><button className="btn secondary" type="submit">Ganti</button></form>}{branches&&branches.length>1&&<form method="get" className="organization-switcher branch-switcher"><label htmlFor="active-branch">Cabang</label><select id="active-branch" name="branch" defaultValue={branchId}>{branches.map((branch:any)=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><button className="btn secondary" type="submit">Pilih</button></form>}<GuidedTour menuKey="stock" initialStatus={(tourProgress?.status||"not_started") as any} initialStep={tourProgress?.current_step||0} autoStart={!tourProgress}/><Link className="btn secondary" href="/app">← Kembali ke workspace</Link></header><section className="sales-page-heading"><span className="eyebrow">MODUL OPERASIONAL</span><h1>Stok & Produk</h1><p className="muted">Kelola katalog, harga, saldo persediaan, dan mutasi barang.</p></section>{(error||branchError||!branchId)&&<p className="notice-error">Data produk atau cabang gagal dimuat.</p>}<StockWorkspace organizationId={org.id} branchId={branchId} role={member.role} products={products||[]} movements={movements||[]}/></main>;
}