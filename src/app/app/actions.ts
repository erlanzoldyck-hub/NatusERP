"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CreateOrganizationState = {
  error?: string;
  name?: string;
  slug?: string;
  success?: boolean;
};

function sanitizeSlug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60).replace(/-+$/g, "");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function createOrganization(_previous: CreateOrganizationState, formData: FormData): Promise<CreateOrganizationState> {
  const name = String(formData.get("name") || "").trim();
  const slug = sanitizeSlug(String(formData.get("slug") || ""));
  if (name.length < 2 || name.length > 120) {
    return { error: "Nama usaha harus terdiri dari 2–120 karakter.", name, slug };
  }
  if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) {
    return { error: "Slug minimal 3 karakter. Coba nama singkat seperti natus-coil.", name, slug };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sesi login berakhir. Silakan masuk lagi.", name, slug };

  const { error } = await supabase.from("organizations").insert({
    name, slug, created_by: user.id, business_mode: "umkm"
  });
  if (error) {
    if (error.code === "23505") return { error: "Slug ini sudah dipakai. Coba tambahkan nama kota atau angka.", name, slug };
    return { error: "Organisasi belum berhasil dibuat: " + error.message, name, slug };
  }
  return { success: true, name, slug };
}

const tourMenus = ["home", "sales", "stock", "employees"] as const;
type TourMenu = (typeof tourMenus)[number];
type TourStatus = "in_progress" | "skipped" | "completed";

export async function saveTourProgress(menuKey: TourMenu, status: TourStatus, currentStep: number) {
  if (!tourMenus.includes(menuKey) || !["in_progress", "skipped", "completed"].includes(status)) {
    throw new Error("Status panduan tidak valid.");
  }
  if (!Number.isInteger(currentStep) || currentStep < 0 || currentStep > 10) {
    throw new Error("Langkah panduan tidak valid.");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sesi login berakhir. Silakan masuk lagi.");

  const { error } = await supabase.from("onboarding_progress").upsert({
    user_id: user.id,
    menu_key: menuKey,
    status,
    current_step: currentStep,
    completed_at: status === "completed" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id,menu_key" });
  if (error) throw new Error("Progress panduan gagal disimpan: " + error.message);
  return { ok: true, status, currentStep };
}

export async function setBusinessMode(organizationId: string, requestedMode: "umkm" | "enterprise") {
  if (!organizationId || !["umkm", "enterprise"].includes(requestedMode)) {
    return { ok: false as const, error: "Pilihan mode tidak valid." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir. Silakan masuk lagi." };

  const { data: membership, error: memberError } = await supabase.from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();

  if (memberError || !membership || !["owner", "admin"].includes(membership.role)) {
    return { ok: false as const, error: "Akun ini tidak memiliki izin mengubah mode organisasi." };
  }

  const { data: updated, error: updateError } = await supabase.from("organizations")
    .update({ business_mode: requestedMode })
    .eq("id", organizationId)
    .select("id,business_mode")
    .maybeSingle();

  if (updateError) return { ok: false as const, error: "Mode gagal disimpan: " + updateError.message };
  if (!updated || updated.business_mode !== requestedMode) {
    return { ok: false as const, error: "Mode belum tersimpan. Periksa izin organisasi lalu coba lagi." };
  }

  return { ok: true as const, mode: updated.business_mode as "umkm" | "enterprise" };
}


export type SaleDraftItem = { productId: string; quantity: number };
export type SaleActionResult = { ok: true; saleId: string; receiptNumber: string } | { ok: false; error: string };

export async function createSale(
  organizationId: string,
  payload: { items: SaleDraftItem[]; paymentMethod: "cash" | "transfer" | "qris" | "other"; note?: string }
): Promise<SaleActionResult> {
  if (!organizationId || !Array.isArray(payload?.items) || payload.items.length < 1 || payload.items.length > 50) {
    return { ok: false, error: "Tambahkan minimal satu item transaksi." };
  }
  if (!["cash", "transfer", "qris", "other"].includes(payload.paymentMethod)) {
    return { ok: false, error: "Metode pembayaran tidak valid." };
  }
  const cleanItems = payload.items.map((item) => ({
    productId: String(item.productId || ""),
    quantity: Number(item.quantity)
  }));
  if (cleanItems.some((item) => !item.productId || !Number.isFinite(item.quantity) || item.quantity <= 0 || item.quantity > 1000000)) {
    return { ok: false, error: "Produk dan jumlah item harus valid." };
  }
  if (new Set(cleanItems.map((item) => item.productId)).size !== cleanItems.length) {
    return { ok: false, error: "Produk yang sama cukup ditambahkan dalam satu baris." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi login berakhir. Silakan masuk lagi." };

  const { data: membership, error: membershipError } = await supabase.from("organization_members")
    .select("role").eq("organization_id", organizationId).eq("user_id", user.id)
    .eq("status", "active").maybeSingle();
  if (membershipError || !membership || !["owner", "admin", "manager", "staff"].includes(membership.role)) {
    return { ok: false, error: "Kamu tidak memiliki akses membuat transaksi di organisasi ini." };
  }

  const productIds = cleanItems.map((item) => item.productId);
  const { data: products, error: productsError } = await supabase.from("products")
    .select("id,name,selling_price,is_active").eq("organization_id", organizationId)
    .in("id", productIds).eq("is_active", true);
  if (productsError) return { ok: false, error: "Produk gagal diperiksa. Coba lagi." };
  if (!products || products.length !== productIds.length) {
    return { ok: false, error: "Ada produk yang tidak aktif atau bukan milik organisasi ini." };
  }

  const productMap = new Map(products.map((product: any) => [product.id, product]));
  const itemRows = cleanItems.map((item) => {
    const product: any = productMap.get(item.productId);
    return { product_id: item.productId, item_name: product.name, quantity: item.quantity, unit_price: Number(product.selling_price) };
  });
  const totalAmount = itemRows.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  if (!Number.isFinite(totalAmount) || totalAmount < 0 || totalAmount > 999999999999) {
    return { ok: false, error: "Total transaksi di luar batas yang diizinkan." };
  }

  const receiptNumber = "NS-" + new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14) + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
  const { data: sale, error: saleError } = await supabase.from("sales").insert({
    organization_id: organizationId,
    receipt_number: receiptNumber,
    total_amount: totalAmount,
    payment_method: payload.paymentMethod,
    note: String(payload.note || "").trim().slice(0, 500) || null,
    created_by: user.id
  }).select("id").single();
  if (saleError || !sale) return { ok: false, error: "Transaksi gagal disimpan. Periksa akses organisasi dan coba lagi." };

  const { error: itemsError } = await supabase.from("sale_items").insert(
    itemRows.map((item) => ({ ...item, sale_id: sale.id }))
  );
  if (itemsError) {
    // Compensating delete: avoid leaving a header without its line items.
    await supabase.from("sales").delete().eq("id", sale.id).eq("organization_id", organizationId);
    return { ok: false, error: "Item transaksi gagal disimpan. Transaksi dibatalkan; silakan coba lagi." };
  }

  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app");
  revalidatePath("/app/penjualan");
  return { ok: true, saleId: sale.id, receiptNumber };
}
