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
  if (user.app_metadata?.account_type === "employee") {
    return { error: "Akun karyawan tidak dapat membuat organisasi baru. Hubungi Owner jika membutuhkan akses lain.", name, slug };
  }

  const { data: memberships, error: membershipError } = await supabase.from("organization_members")
    .select("status,role").eq("user_id", user.id);
  if (membershipError) return { error: "Status akses organisasi tidak dapat diverifikasi.", name, slug };
  if ((memberships?.length || 0) > 0 && !memberships?.some((membership) => membership.status === "active" && ["owner", "admin"].includes(membership.role))) {
    return { error: "Hanya Owner atau Admin aktif yang dapat membuat organisasi tambahan.", name, slug };
  }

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
  branchId: string,
  payload: { items: SaleDraftItem[]; paymentMethod: "cash" | "transfer" | "qris" | "other"; note?: string }
): Promise<SaleActionResult> {
  if (!organizationId || !branchId || !Array.isArray(payload?.items) || payload.items.length < 1 || payload.items.length > 50) {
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
    p_branch_id: branchId,
    p_items: items,
    p_payment_method: payload.paymentMethod,
    p_note: String(payload.note || "").trim().slice(0, 500) || null
  });
  if (error) {
    const message = error.message || "";
    if (/insufficient stock/i.test(message)) {
      return { ok: false, error: "Stok tidak mencukupi untuk jumlah transaksi ini." };
    }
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
  revalidatePath("/app/stok");
  return { ok: true, saleId: row.sale_id, receiptNumber: row.receipt_number, totalAmount: Number(row.total_amount) };
}

export async function voidSale(organizationId: string, saleId: string, reason: string) {
  if (!organizationId || !saleId || typeof reason !== "string" || reason.trim().length < 5 || reason.trim().length > 500) {
    return { ok: false as const, error: "Alasan void wajib 5–500 karakter." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir. Silakan masuk lagi." };

  // Bind the requested sale to the active organization before calling the
  // SECURITY DEFINER RPC. The RPC remains the authoritative role/status check.
  const { data: scopedSale, error: scopeError } = await supabase
    .from("sales")
    .select("id, status")
    .eq("id", saleId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (scopeError || !scopedSale) {
    return { ok: false as const, error: "Transaksi tidak ditemukan di organisasi aktif." };
  }
  if (scopedSale.status === "void") {
    return { ok: false as const, error: "Transaksi ini sudah dibatalkan." };
  }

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
  revalidatePath("/app/stok");
  revalidatePath("/app");
  return { ok: true as const };
}

export async function saveProduct(organizationId:string,branchId:string,input:{name:string;sku:string;unit:string;purchasePrice:number;sellingPrice:number;minStockQty:number}){
 if(typeof organizationId!=="string"||!organizationId||typeof branchId!=="string"||!branchId||!input||typeof input!=="object"||typeof input.name!=="string"||input.name.trim().length<1||input.name.length>160||typeof input.sku!=="string"||typeof input.unit!=="string"||input.unit.trim().length<1||input.unit.length>24||typeof input.purchasePrice!=="number"||typeof input.sellingPrice!=="number"||typeof input.minStockQty!=="number"||![input.purchasePrice,input.sellingPrice,input.minStockQty].every(v=>Number.isFinite(v)&&v>=0))return {ok:false as const,error:"Data produk tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data:member}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
 if(!member||!["owner","admin","manager"].includes(member.role))return {ok:false as const,error:"Tidak memiliki izin mengelola produk."};
 const {error}=await supabase.from("products").insert({organization_id:organizationId,branch_id:branchId,name:input.name.trim(),sku:input.sku.trim()||null,unit:input.unit.trim(),purchase_price:input.purchasePrice,selling_price:input.sellingPrice,min_stock_qty:input.minStockQty});
 if(error)return {ok:false as const,error:error.code==="23505"?"SKU sudah digunakan.":"Produk gagal disimpan."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/stok");revalidatePath("/app");return {ok:true as const};
}

export async function updateProduct(organizationId:string,productId:string,input:{name:string;sku:string;unit:string;purchasePrice:number;sellingPrice:number;minStockQty:number}){
 if(typeof organizationId!=="string"||!organizationId||typeof productId!=="string"||!productId||!input||typeof input!=="object"||typeof input.name!=="string"||input.name.trim().length<1||input.name.length>160||typeof input.sku!=="string"||typeof input.unit!=="string"||input.unit.trim().length<1||input.unit.trim().length>24||typeof input.purchasePrice!=="number"||typeof input.sellingPrice!=="number"||typeof input.minStockQty!=="number"||![input.purchasePrice,input.sellingPrice,input.minStockQty].every(v=>Number.isFinite(v)&&v>=0))return {ok:false as const,error:"Data produk tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data:member}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
 if(!member||!["owner","admin","manager"].includes(member.role))return {ok:false as const,error:"Tidak memiliki izin mengubah produk."};
 const {error}=await supabase.from("products").update({name:input.name.trim(),sku:input.sku.trim()||null,unit:input.unit,purchase_price:input.purchasePrice,selling_price:input.sellingPrice,min_stock_qty:input.minStockQty}).eq("id",productId).eq("organization_id",organizationId);
 if(error)return {ok:false as const,error:error.code==="23505"?"SKU sudah digunakan.":"Produk gagal diperbarui."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/stok");revalidatePath("/app");return {ok:true as const};
}
export async function archiveProduct(organizationId:string,productId:string){
 if(!organizationId||!productId)return {ok:false as const,error:"Produk tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data:member}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
 if(!member||!["owner","admin","manager"].includes(member.role))return {ok:false as const,error:"Tidak memiliki izin mengarsipkan produk."};
 const {error}=await supabase.from("products").update({is_active:false}).eq("id",productId).eq("organization_id",organizationId);
 if(error)return {ok:false as const,error:"Produk gagal diarsipkan."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/stok");revalidatePath("/app");return {ok:true as const};
}

export async function recordStockMovement(organizationId:string,branchId:string,input:{productId:string;movementType:"in"|"out"|"adjustment";quantity:number;note:string}){
 if(typeof organizationId!=="string"||!organizationId||typeof branchId!=="string"||!branchId||!input||typeof input!=="object"||typeof input.productId!=="string"||!input.productId||!["in","out","adjustment"].includes(input.movementType)||typeof input.quantity!=="number"||!Number.isFinite(input.quantity)||input.quantity<=0||typeof input.note!=="string")return {ok:false as const,error:"Jenis mutasi tidak diizinkan atau data mutasi tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data,error}=await supabase.rpc("record_stock_movement",{p_organization_id:organizationId,p_branch_id:branchId,p_product_id:input.productId,p_movement_type:input.movementType,p_quantity:input.quantity,p_note:input.note.trim().slice(0,500)||null});
 if(error)return {ok:false as const,error:/insufficient stock/i.test(error.message)?"Stok tidak mencukupi.":/not authorized/i.test(error.message)?"Tidak memiliki izin mutasi stok.":"Mutasi gagal disimpan."};
 const row=Array.isArray(data)?data[0]:data;const {revalidatePath}=await import("next/cache");revalidatePath("/app/stok");revalidatePath("/app");return {ok:true as const,stock:Number(row?.resulting_stock||0)};
}
export async function saveEmployee(organizationId:string,branchId:string,input:{employeeCode:string;fullName:string;jobTitle:string;phone:string;employmentStatus:string;joinedOn:string|null;baseSalary:number;fixedAllowance:number;bpjsHealthEnabled:boolean;bpjsEmploymentEnabled:boolean;ptkpStatus:string}){
 const employeeCode = typeof input?.employeeCode === "string" ? input.employeeCode.trim().toUpperCase() : "";
 if(typeof organizationId!=="string"||!organizationId||!input||typeof input!=="object"||
   typeof input.fullName!=="string"||input.fullName.trim().length<2||input.fullName.length>160||
   typeof input.employmentStatus!=="string"||!["active","inactive","contract"].includes(input.employmentStatus)||
   (input.employeeCode!=="" && (typeof input.employeeCode!=="string"||input.employeeCode.length>60||!/^[A-Z0-9][A-Z0-9._-]{0,59}$/.test(employeeCode)))||
   typeof input.jobTitle!=="string"||input.jobTitle.length>120||
   typeof input.phone!=="string"||input.phone.length>40||
   !Number.isFinite(input.baseSalary)||input.baseSalary<0||
   !Number.isFinite(input.fixedAllowance)||input.fixedAllowance<0||
   typeof input.bpjsHealthEnabled!=="boolean"||typeof input.bpjsEmploymentEnabled!=="boolean"||
   typeof input.ptkpStatus!=="string"||!["TK/0","TK/1","TK/2","TK/3","K/0","K/1","K/2","K/3"].includes(input.ptkpStatus)||
   (input.joinedOn!==null&&(typeof input.joinedOn!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(input.joinedOn))))
   return {ok:false as const,error:"Data karyawan tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data:member}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
 if(!member||!["owner","admin","hr"].includes(member.role))return {ok:false as const,error:"Tidak memiliki izin mengelola karyawan."};
 const {error}=await supabase.from("employees").insert({organization_id:organizationId,branch_id:branchId,employee_code:employeeCode||null,full_name:input.fullName.trim(),job_title:input.jobTitle.trim()||null,phone:input.phone.trim()||null,employment_status:input.employmentStatus,joined_on:input.joinedOn,base_salary:input.baseSalary,fixed_allowance:input.fixedAllowance,bpjs_health_enabled:input.bpjsHealthEnabled,bpjs_employment_enabled:input.bpjsEmploymentEnabled,ptkp_status:input.ptkpStatus});
 if(error)return {ok:false as const,error:error.code==="23505"?"Kode karyawan sudah digunakan.":"Data karyawan gagal disimpan."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/karyawan");revalidatePath("/app");return {ok:true as const};
}

export async function updateEmployee(organizationId:string,employeeId:string,input:{employeeCode:string;fullName:string;jobTitle:string;phone:string;employmentStatus:string;joinedOn:string|null;baseSalary:number;fixedAllowance:number;bpjsHealthEnabled:boolean;bpjsEmploymentEnabled:boolean;ptkpStatus:string}){
 const employeeCode=typeof input?.employeeCode==="string"?input.employeeCode.trim().toUpperCase():"";
 if(typeof organizationId!=="string"||!organizationId||typeof employeeId!=="string"||!employeeId||!input||typeof input!=="object"||
   typeof input.fullName!=="string"||input.fullName.trim().length<2||input.fullName.length>160||
   typeof input.employmentStatus!=="string"||!["active","inactive","contract"].includes(input.employmentStatus)||
   (input.employeeCode!==""&&(typeof input.employeeCode!=="string"||input.employeeCode.length>60||!/^[A-Z0-9][A-Z0-9._-]{0,59}$/.test(employeeCode)))||
   typeof input.jobTitle!=="string"||input.jobTitle.length>120||typeof input.phone!=="string"||input.phone.length>40||
   !Number.isFinite(input.baseSalary)||input.baseSalary<0||!Number.isFinite(input.fixedAllowance)||input.fixedAllowance<0||
   typeof input.bpjsHealthEnabled!=="boolean"||typeof input.bpjsEmploymentEnabled!=="boolean"||
   typeof input.ptkpStatus!=="string"||!["TK/0","TK/1","TK/2","TK/3","K/0","K/1","K/2","K/3"].includes(input.ptkpStatus)||
   (input.joinedOn!==null&&(typeof input.joinedOn!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(input.joinedOn))))
   return {ok:false as const,error:"Data karyawan tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data:member}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
 if(!member||!["owner","admin","hr"].includes(member.role))return {ok:false as const,error:"Tidak memiliki izin mengubah karyawan."};
 const {data,error}=await supabase.from("employees").update({employee_code:employeeCode||null,full_name:input.fullName.trim(),job_title:input.jobTitle.trim()||null,phone:input.phone.trim()||null,employment_status:input.employmentStatus,joined_on:input.joinedOn,base_salary:input.baseSalary,fixed_allowance:input.fixedAllowance,bpjs_health_enabled:input.bpjsHealthEnabled,bpjs_employment_enabled:input.bpjsEmploymentEnabled,ptkp_status:input.ptkpStatus}).eq("id",employeeId).eq("organization_id",organizationId).select("id").maybeSingle();
 if(error)return {ok:false as const,error:error.code==="23505"?"Kode karyawan sudah digunakan.":"Data karyawan gagal diperbarui."};
 if(!data)return {ok:false as const,error:"Karyawan tidak ditemukan di organisasi aktif."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/karyawan");revalidatePath("/app");return {ok:true as const};
}

export async function createPayrollRun(organizationId:string,periodStart:string,periodEnd:string,items:{employeeId:string;additions:number;bpjsHealthEmployee:number;bpjsEmploymentEmployee:number;pph21:number;otherDeductions:number;employerContributions:number}[]){
 if(!organizationId||!/^\d{4}-\d{2}-\d{2}$/.test(periodStart)||!/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)||periodEnd<periodStart||!Array.isArray(items)||items.length<1||items.length>500||items.some(x=>!x.employeeId||![x.additions,x.bpjsHealthEmployee,x.bpjsEmploymentEmployee,x.pph21,x.otherDeductions,x.employerContributions].every(v=>Number.isFinite(v)&&v>=0)))return {ok:false as const,error:"Periode atau komponen payroll tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data,error}=await supabase.rpc("create_payroll_run",{p_organization_id:organizationId,p_period_start:periodStart,p_period_end:periodEnd,p_items:items.map(x=>({employee_id:x.employeeId,additions:x.additions,bpjs_health_employee:x.bpjsHealthEmployee,bpjs_employment_employee:x.bpjsEmploymentEmployee,pph21:x.pph21,other_deductions:x.otherDeductions,employer_contributions:x.employerContributions}))});
 if(error)return {ok:false as const,error:/not authorized/i.test(error.message)?"Tidak memiliki izin membuat payroll.":"Payroll gagal dibuat. Periksa data karyawan."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/payroll");return {ok:true as const};
}
export async function transitionPayroll(organizationId:string,runId:string,status:"approved"|"paid"){
 if(!organizationId||!runId||!["approved","paid"].includes(status))return {ok:false as const,error:"Perubahan status tidak valid."};
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return {ok:false as const,error:"Sesi login berakhir."};
 const {data:member}=await supabase.from("organization_members").select("role").eq("organization_id",organizationId).eq("user_id",user.id).eq("status","active").maybeSingle();
 if(!member||!["owner","admin"].includes(member.role))return {ok:false as const,error:"Hanya owner/admin yang dapat menyetujui payroll."};
 const expectedPreviousStatus = status === "approved" ? "draft" : "approved";
 const {data,error}=await supabase.from("payroll_runs").update({status}).eq("id",runId).eq("organization_id",organizationId).eq("status",expectedPreviousStatus).select("id").maybeSingle();
 if(error||!data)return {ok:false as const,error:"Transisi payroll ditolak. Periksa status sebelumnya."};
 const {revalidatePath}=await import("next/cache");revalidatePath("/app/payroll");return {ok:true as const};
}


export async function saveDonationDestination(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: allowed, error: accessError } = await supabase.rpc("is_current_user_master_admin");
  if (accessError || allowed !== true) redirect("/app?error=Akses%20Master%20Admin%20ditolak");
  const provider = String(formData.get("provider") || "");
  const accountLabel = String(formData.get("account_label") || "").trim();
  const accountNumber = String(formData.get("account_number") || "").trim();
  const accountHolder = String(formData.get("account_holder") || "").trim();
  const note = String(formData.get("note") || "").trim().slice(0, 240);
  if (!["DANA", "OVO", "GoPay", "ShopeePay", "Bank"].includes(provider) || accountLabel.length < 2 || accountLabel.length > 80 || accountNumber.length < 4 || accountNumber.length > 80 || accountHolder.length < 2 || accountHolder.length > 120) {
    redirect("/app/master-admin?error=Periksa%20kembali%20data%20tujuan%20donasi");
  }
  const { error } = await supabase.from("donation_destinations").insert({ provider, account_label: accountLabel, account_number: accountNumber, account_holder: accountHolder, note: note || null, is_active: true });
  if (error) redirect("/app/master-admin?error=Tujuan%20donasi%20gagal%20disimpan");
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/master-admin");
  redirect("/app/master-admin?notice=Tujuan%20donasi%20berhasil%20ditambahkan");
}

export async function setDonationDestinationStatus(formData: FormData) {
  const id = String(formData.get("id") || "");
  const active = String(formData.get("active") || "") === "true";
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/app/master-admin?error=ID%20tujuan%20donasi%20tidak%20valid");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: allowed, error: accessError } = await supabase.rpc("is_current_user_master_admin");
  if (accessError || allowed !== true) redirect("/app?error=Akses%20Master%20Admin%20ditolak");
  const { error } = await supabase.from("donation_destinations").update({ is_active: active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) redirect("/app/master-admin?error=Status%20tujuan%20donasi%20gagal%20diubah");
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/master-admin");
  redirect("/app/master-admin?notice=Status%20tujuan%20donasi%20diperbarui");
}


export async function saveAttendanceRecord(
  organizationId: string,
  input: { employeeId: string; attendanceDate: string; status: "present" | "late" | "sick" | "permission" | "absent" | "holiday"; checkInAt?: string; checkOutAt?: string; note?: string }
) {
  if (typeof organizationId !== "string" || !organizationId ||
      !input || typeof input !== "object" ||
      typeof input.employeeId !== "string" || !input.employeeId ||
      typeof input.attendanceDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.attendanceDate) ||
      typeof input.status !== "string" || !["present","late","sick","permission","absent","holiday"].includes(input.status) ||
      (input.note !== undefined && typeof input.note !== "string") || (input.note || "").length > 500 ||
      (input.checkInAt !== undefined && (typeof input.checkInAt !== "string" || input.checkInAt.length > 64)) ||
      (input.checkOutAt !== undefined && (typeof input.checkOutAt !== "string" || input.checkOutAt.length > 64))) {
    return { ok: false as const, error: "Data absensi tidak valid." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { data: member } = await supabase.from("organization_members").select("role")
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!member || !["owner","admin","hr"].includes(member.role)) {
    return { ok: false as const, error: "Tidak memiliki izin mengelola absensi." };
  }
  const { data: employee } = await supabase.from("employees").select("id")
    .eq("id", input.employeeId).eq("organization_id", organizationId).maybeSingle();
  if (!employee) return { ok: false as const, error: "Karyawan tidak ditemukan di organisasi ini." };
  const checkInDate = input.checkInAt ? new Date(input.checkInAt) : null;
  const checkOutDate = input.checkOutAt ? new Date(input.checkOutAt) : null;
  if ((checkInDate && !Number.isFinite(checkInDate.getTime())) || (checkOutDate && !Number.isFinite(checkOutDate.getTime()))) {
    return { ok: false as const, error: "Format jam masuk atau pulang tidak valid." };
  }
  const checkIn = checkInDate?.toISOString() || null;
  const checkOut = checkOutDate?.toISOString() || null;
  if (checkIn && checkOut && checkOut < checkIn) return { ok: false as const, error: "Jam pulang tidak boleh lebih awal dari jam masuk." };
  const { error } = await supabase.from("attendance_records").upsert({
    organization_id: organizationId, employee_id: input.employeeId, attendance_date: input.attendanceDate,
    attendance_status: input.status, check_in_at: checkIn, check_out_at: checkOut,
    note: input.note?.trim() || null, source: "manual", recorded_by: user.id, updated_at: new Date().toISOString()
  }, { onConflict: "employee_id,attendance_date" });
  if (error) return { ok: false as const, error: "Absensi gagal disimpan. Periksa data dan izin." };
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/absensi");
  return { ok: true as const };
}

export async function createLeaveRequest(
  organizationId: string,
  input: { employeeId: string; leaveType: "annual" | "sick" | "permission" | "maternity" | "unpaid" | "other"; startsOn: string; endsOn: string; reason: string }
) {
  if (typeof organizationId !== "string" || !organizationId ||
      !input || typeof input !== "object" ||
      typeof input.employeeId !== "string" || !input.employeeId ||
      typeof input.startsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) ||
      typeof input.endsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.endsOn) || input.endsOn < input.startsOn ||
      typeof input.leaveType !== "string" || !["annual","sick","permission","maternity","unpaid","other"].includes(input.leaveType) ||
      typeof input.reason !== "string" || input.reason.trim().length < 3 || input.reason.length > 1000) {
    return { ok: false as const, error: "Periksa kembali jenis, tanggal, dan alasan pengajuan." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { data: member } = await supabase.from("organization_members").select("role")
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!member || !["owner","admin","hr"].includes(member.role)) {
    return { ok: false as const, error: "Hanya Owner, Admin, atau HR yang dapat mencatat pengajuan saat ini." };
  }
  const { data: employee } = await supabase.from("employees").select("id")
    .eq("id", input.employeeId).eq("organization_id", organizationId).maybeSingle();
  if (!employee) return { ok: false as const, error: "Karyawan tidak ditemukan di organisasi ini." };
  const { error } = await supabase.from("leave_requests").insert({
    organization_id: organizationId, employee_id: input.employeeId, leave_type: input.leaveType,
    starts_on: input.startsOn, ends_on: input.endsOn, reason: input.reason.trim(), requested_by: user.id
  });
  if (error) return { ok: false as const, error: "Pengajuan izin/cuti gagal disimpan." };
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/absensi");
  return { ok: true as const };
}

export async function reviewLeaveRequest(
  organizationId: string,
  requestId: string,
  decision: "approved" | "rejected",
  reviewerNote = ""
) {
  if (typeof organizationId !== "string" || !organizationId ||
      typeof requestId !== "string" || !requestId ||
      !["approved","rejected"].includes(decision) ||
      typeof reviewerNote !== "string" || reviewerNote.length > 500) {
    return { ok: false as const, error: "Keputusan tidak valid." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { data: member } = await supabase.from("organization_members").select("role")
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!member || !["owner","admin","hr"].includes(member.role)) {
    return { ok: false as const, error: "Tidak memiliki izin menyetujui pengajuan." };
  }
  const { data, error } = await supabase.from("leave_requests").update({
    status: decision, reviewed_by: user.id, reviewed_at: new Date().toISOString(),
    reviewer_note: reviewerNote.trim() || null, updated_at: new Date().toISOString()
  }).eq("id", requestId).eq("organization_id", organizationId).eq("status", "pending").select("id").maybeSingle();
  if (error || !data) return { ok: false as const, error: "Pengajuan sudah diproses atau tidak ditemukan." };
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/absensi");
  return { ok: true as const };
}


export async function manageEmployeeAuth(
  organizationId: string,
  employeeId: string,
  operation: "provision" | "reset" | "disable" | "enable",
  password = ""
) {
  const validId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  if (typeof organizationId !== "string" || !validId(organizationId) ||
      typeof employeeId !== "string" || !validId(employeeId) ||
      !["provision","reset","disable","enable"].includes(operation) ||
      ((operation === "provision" || operation === "reset") &&
        (typeof password !== "string" || password.length < 12 || password.length > 128))) {
    return { ok: false as const, error: "Permintaan akses karyawan tidak valid." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { data: membership } = await supabase.from("organization_members").select("role")
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!membership || !["owner","admin"].includes(membership.role)) {
    return { ok: false as const, error: "Hanya Owner atau Admin yang dapat mengatur akses login karyawan." };
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return { ok: false as const, error: "Sesi login tidak tersedia. Masuk ulang." };
  const { data, error } = await supabase.functions.invoke("employee-auth-admin", {
    body: { organizationId, employeeId, operation, ...(password ? { password } : {}) },
    headers: { Authorization: "Bearer " + session.access_token }
  });
  if (error || !data?.ok) {
    return { ok: false as const, error: data?.error || "Pengaturan akses karyawan gagal. Coba lagi." };
  }
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/karyawan");
  revalidatePath("/app");
  return { ok: true as const, message: String(data.message || "Akses karyawan diperbarui.") };
}


export async function updateDonationDestination(formData: FormData) {
  const id = String(formData.get("id") || "").trim();
  const provider = String(formData.get("provider") || "");
  const accountLabel = String(formData.get("account_label") || "").trim();
  const accountNumber = String(formData.get("account_number") || "").trim();
  const accountHolder = String(formData.get("account_holder") || "").trim();
  const note = String(formData.get("note") || "").trim().slice(0, 240);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["DANA","OVO","GoPay","ShopeePay","Bank"].includes(provider) ||
      accountLabel.length < 2 || accountLabel.length > 80 || accountNumber.length < 4 || accountNumber.length > 80 ||
      accountHolder.length < 2 || accountHolder.length > 120) {
    redirect("/app/master-admin?error=Data%20tujuan%20pembayaran%20tidak%20valid");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: allowed, error: accessError } = await supabase.rpc("is_current_user_master_admin");
  if (accessError || allowed !== true) redirect("/app?error=Akses%20Master%20Admin%20ditolak");
  const { error } = await supabase.from("donation_destinations").update({
    provider, account_label: accountLabel, account_number: accountNumber,
    account_holder: accountHolder, note: note || null, updated_at: new Date().toISOString()
  }).eq("id", id);
  if (error) redirect("/app/master-admin?error=Tujuan%20pembayaran%20gagal%20diperbarui");
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/master-admin");
  redirect("/app/master-admin?notice=Tujuan%20pembayaran%20berhasil%20diperbarui");
}

export async function deleteDonationDestination(formData: FormData) {
  const id = String(formData.get("id") || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/app/master-admin?error=ID%20tujuan%20pembayaran%20tidak%20valid");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: allowed, error: accessError } = await supabase.rpc("is_current_user_master_admin");
  if (accessError || allowed !== true) redirect("/app?error=Akses%20Master%20Admin%20ditolak");
  const { error } = await supabase.from("donation_destinations").delete().eq("id", id);
  if (error) redirect("/app/master-admin?error=Tujuan%20pembayaran%20tidak%20dapat%20dihapus");
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app/master-admin");
  redirect("/app/master-admin?notice=Tujuan%20pembayaran%20berhasil%20dihapus");
}

export async function updateMemberProfile(formData: FormData) {
  const displayName = String(formData.get("display_name") || "").trim();
  if (displayName.length < 2 || displayName.length > 80) {
    redirect("/app/pengaturan?error=Nama%20harus%202%E2%80%9380%20karakter");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.account_type === "employee") redirect("/app/me");
  const { error } = await supabase.auth.updateUser({ data: { ...(user.user_metadata || {}), display_name: displayName } });
  if (error) redirect("/app/pengaturan?error=Profil%20gagal%20diperbarui");
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/app");
  revalidatePath("/app/pengaturan");
  redirect("/app/pengaturan?notice=Profil%20berhasil%20diperbarui");
}

export async function sendMemberPasswordReset() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  if (user.app_metadata?.account_type === "employee") redirect("/app/me");
  const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
    redirectTo: "https://natuserp.vercel.app/auth/callback?next=%2Freset-password%2Fupdate"
  });
  if (error) redirect("/app/pengaturan?error=Email%20pemulihan%20gagal%20dikirim");
  redirect("/app/pengaturan?notice=Jika%20email%20terdaftar%2C%20tautan%20pemulihan%20akan%20dikirim");
}

export async function signOutAllSessions() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) redirect("/app/pengaturan?error=Gagal%20mengakhiri%20semua%20sesi");
  redirect("/login?notice=Semua%20sesi%20login%20sudah%20diakhiri");
}
