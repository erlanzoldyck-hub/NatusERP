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
export type SaleActionResult = { ok: true; saleId: string; receiptNumber: string; totalAmount: number } | { ok: false; error: string };

export async function createSale(
  organizationId: string,
  payload: { items: SaleDraftItem[]; paymentMethod: "cash" | "transfer" | "qris" | "other"; note?: string }
): Promise<SaleActionResult> {
  if (!organizationId || !Array.isArray(payload?.items) || payload.items.length < 1 || payload.items.length > 50) {
    return { ok: false, error: "Tambahkan 1–50 item transaksi." };
  }
  if (!["cash", "transfer", "qris", "other"].includes(payload.paymentMethod)) {
    return { ok: false, error: "Metode pembayaran tidak valid." };
  }
  const items = payload.items.map((item) => ({
    product_id: String(item?.productId || ""),
    quantity: Number(item?.quantity)
  }));
  if (items.some((item) => !item.product_id || !Number.isFinite(item.quantity) || item.quantity <= 0 || item.quantity > 1000000)) {
    return { ok: false, error: "Produk dan jumlah item harus valid." };
  }
  if (new Set(items.map((item) => item.product_id)).size !== items.length) {
    return { ok: false, error: "Produk yang sama cukup ditambahkan dalam satu baris." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesi login berakhir. Silakan masuk lagi." };

  const { data, error } = await supabase.rpc("create_sale", {
    p_organization_id: organizationId,
    p_items: items,
    p_payment_method: payload.paymentMethod,
    p_note: String(payload.note || "").trim().slice(0, 500) || null
  });
  if (error) {
    const message = error.message || "";
    if (/not authorized|permission denied/i.test(message)) {
      return { ok: false, error: "Akun ini tidak memiliki izin membuat transaksi di organisasi tersebut." };
    }
    if (/inactive or outside organization|invalid product|invalid payment|quantity|duplicate/i.test(message)) {
      return { ok: false, error: "Produk, jumlah, atau metode pembayaran tidak valid. Periksa kembali transaksi." };
    }
    return { ok: false, error: "Transaksi gagal disimpan. Tidak ada transaksi parsial yang ditinggalkan." };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.sale_id || !row?.receipt_number) {
    return { ok: false, error: "Database belum mengembalikan bukti transaksi. Muat ulang sebelum mencoba lagi." };
  }

  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app");
  revalidatePath("/app/penjualan");
  return { ok: true, saleId: row.sale_id, receiptNumber: row.receipt_number, totalAmount: Number(row.total_amount) };
}

export async function voidSale(organizationId: string, saleId: string, reason: string) {
  if (!organizationId || !saleId || typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500) {
    return { ok: false as const, error: "Alasan void wajib 5–500 karakter." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir. Silakan masuk lagi." };

  const { data, error } = await supabase.rpc("void_sale", {
    p_sale_id: saleId,
    p_reason: reason.trim()
  });
  if (error) {
    if (/not authorized|permission denied/i.test(error.message || "")) {
      return { ok: false as const, error: "Hanya owner, admin, atau manager yang dapat membatalkan transaksi." };
    }
    if (/already void/i.test(error.message || "")) {
      return { ok: false as const, error: "Transaksi ini sudah dibatalkan." };
    }
    return { ok: false as const, error: "Void gagal. Status transaksi tidak diubah." };
  }
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/penjualan");
  return { ok: true as const };
}
