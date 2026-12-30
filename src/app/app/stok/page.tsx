import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StockWorkspace } from "./StockWorkspace";
import { GuidedTour } from "../GuidedTour";
export default async function StockPage(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login");
 const {data:members}=await supabase.from("organization_members").select("organization_id,role,organizations(id,name)").eq("user_id",user.id).eq("status","active");
 const {data:tourProgress}=await supabase.from("onboarding_progress").select("status,current_step").eq("user_id",user.id).eq("menu_key","stock").maybeSingle();
 const member:any=members?.[0], org:any=member?.organizations; if(!org) redirect("/app");
 const [{data:products,error},{data:movements}]=await Promise.all([
  supabase.from("products").select("id,sku,name,unit,purchase_price,selling_price,stock_qty,min_stock_qty,is_active").eq("organization_id",org.id).order("name"),
  supabase.from("stock_movements").select("id,product_id,movement_type,quantity,note,occurred_at,products(name)").eq("organization_id",org.id).order("occurred_at",{ascending:false}).limit(100)
 ]);
 return <main className="shell"><header className="topbar"><div><div className="brand">Natus<span>ERP</span></div><div className="muted">{org.name} · Stok</div></div><GuidedTour menuKey="stock" initialStatus={(tourProgress?.status||"not_started") as any} initialStep={tourProgress?.current_step||0} autoStart={!tourProgress}/><Link className="btn secondary" href="/app">← Kembali ke workspace</Link></header><section className="sales-page-heading"><span className="eyebrow">MODUL OPERASIONAL</span><h1>Stok & Produk</h1><p className="muted">Kelola katalog, harga, saldo persediaan, dan mutasi barang.</p></section>{error&&<p className="notice-error">Data produk gagal dimuat.</p>}<StockWorkspace organizationId={org.id} role={member.role} products={products||[]} movements={movements||[]}/></main>;
}