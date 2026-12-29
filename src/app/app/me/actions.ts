"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function employeeCheckIn(note: string) {
  if (typeof note !== "string" || note.length > 500) return { ok: false as const, error: "Catatan maksimal 500 karakter." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { error } = await supabase.rpc("employee_check_in", { p_note: note.trim() || null });
  if (error) return { ok: false as const, error: "Check-in gagal. Pastikan kamu belum mencatat kehadiran hari ini." };
  revalidatePath("/app/me");
  return { ok: true as const, message: "Check-in berhasil dicatat." };
}

export async function employeeCheckOut() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { error } = await supabase.rpc("employee_check_out");
  if (error) return { ok: false as const, error: "Check-out gagal. Pastikan kamu sudah check-in hari ini." };
  revalidatePath("/app/me");
  return { ok: true as const, message: "Check-out berhasil dicatat." };
}

export async function employeeRequestLeave(input: {
  leaveType: "annual" | "sick" | "permission" | "maternity" | "unpaid" | "other";
  startsOn: string; endsOn: string; reason: string;
}) {
  if (!input || typeof input !== "object" ||
      typeof input.leaveType !== "string" ||
      !["annual","sick","permission","maternity","unpaid","other"].includes(input.leaveType) ||
      typeof input.startsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn) ||
      typeof input.endsOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.endsOn) ||
      input.endsOn < input.startsOn ||
      typeof input.reason !== "string" || input.reason.trim().length < 3 || input.reason.length > 1000) {
    return { ok: false as const, error: "Periksa kembali jenis, tanggal, dan alasan pengajuan." };
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sesi login berakhir." };
  const { error } = await supabase.rpc("employee_request_leave", {
    p_leave_type: input.leaveType, p_starts_on: input.startsOn,
    p_ends_on: input.endsOn, p_reason: input.reason.trim()
  });
  if (error) return { ok: false as const, error: "Pengajuan gagal. Periksa tanggal atau pengajuan yang bertabrakan." };
  revalidatePath("/app/me");
  return { ok: true as const, message: "Pengajuan izin/cuti berhasil dikirim ke HR." };
}
