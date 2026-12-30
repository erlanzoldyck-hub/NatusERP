import { cookies } from "next/headers";
export const ACTIVE_ORGANIZATION_COOKIE = "natuserp_active_organization";
export async function getOrganizationContext(supabase: any, userId: string) {
  const { data, error } = await supabase.from("organization_members")
    .select("organization_id,role,organizations(id,name,slug,business_mode)")
    .eq("user_id", userId).eq("status", "active").order("created_at", { ascending: true });
  if (error) throw new Error("Daftar organisasi aktif tidak dapat diverifikasi.");
  const memberships = (data || []).filter((item: any) => item?.organizations?.id);
  const store = await cookies();
  const requestedId = store.get(ACTIVE_ORGANIZATION_COOKIE)?.value;
  const membership = memberships.find((item: any) => item.organization_id === requestedId) || memberships[0] || null;
  return { memberships, membership, organization: membership?.organizations || null };
}
