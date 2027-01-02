const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (relative) => {
  const file = path.join(root, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
};
let passed = 0;
function check(condition, label) {
  if (!condition) {
    console.error("FAIL:", label);
    process.exitCode = 1;
    return;
  }
  passed += 1;
  console.log("PASS:", label);
}

const migrationDirectory = path.join(root, "supabase/migrations");
if (fs.existsSync(migrationDirectory)) {
  const migrationVersions = fs.readdirSync(migrationDirectory)
    .filter((name) => /^\d{14}_.+\.sql$/.test(name))
    .map((name) => name.slice(0, 14));
  check(new Set(migrationVersions).size === migrationVersions.length,
    "Supabase migration source files use unique 14-digit version prefixes");
}

const callback = read("src/app/auth/callback/route.ts");
if (callback) {
  check(callback.includes("target.origin !== base.origin") && callback.includes('value.includes("\\\\")'),
    "auth callback rejects external and backslash-based redirects");
}
const signup = read("src/app/daftar/actions.ts");
if (signup) check(signup.includes("password.length < 12") && signup.includes('https://natuserp.vercel.app'),
  "registration enforces 12 characters and canonical confirmation origin");
const recovery = read("src/app/reset-password/actions.ts");
if (recovery) check(recovery.includes("password.length < 12") && recovery.includes('https://natuserp.vercel.app'),
  "password recovery enforces 12 characters and canonical origin");

const lock = read("package-lock.json");
if (lock) {
  const parsed = JSON.parse(lock);
  const postcss = parsed.packages?.["node_modules/postcss"]?.version;
  check(Boolean(postcss) && postcss.localeCompare("8.5.23", undefined, { numeric: true }) >= 0,
    "committed lockfile resolves patched PostCSS 8.5.23 or newer");
}

const sales = read("supabase/migrations/20261231044316_atomic_sales_inventory_permissions.sql");
check(Boolean(sales), "applied sales security migration is present in source control");
if (sales) {
  check(/create or replace function public\.create_sale[\s\S]*?security definer/i.test(sales),
    "sale creation runs through SECURITY DEFINER RPC");
  check(/record_stock_movement\([\s\S]*?'out'/i.test(sales),
    "sale creation deducts stock through immutable OUT movements");
  check(/create or replace function public\.void_sale[\s\S]*?security definer/i.test(sales),
    "sale void runs through SECURITY DEFINER RPC");
  check(/stock_qty\s*=\s*p\.stock_qty\s*\+\s*si\.quantity/i.test(sales) &&
    /'in',\s*si\.quantity/i.test(sales),
    "void restores stock and records matching IN movements");
  check(/revoke insert, update, delete on public\.sales from authenticated/i.test(sales) &&
    /revoke insert, update, delete on public\.sale_items from authenticated/i.test(sales) &&
    /revoke insert, update, delete on public\.stock_movements from authenticated/i.test(sales),
    "direct sales, line-item and stock-ledger writes are revoked");
  const insertGrant = sales.match(/grant insert \(([^)]+)\)\s+on public\.products/i)?.[1] || "";
  const updateGrant = sales.match(/grant update \(([^)]+)\)\s+on public\.products/i)?.[1] || "";
  check(Boolean(insertGrant && updateGrant) && !/(?:^|,\s*)stock_qty(?:\s*,|$)/i.test(insertGrant + updateGrant),
    "authenticated product writes cannot modify stock_qty");
  check(/auth\.jwt\(\)\s*->\s*'app_metadata'[\s\S]*?account_type[\s\S]*?employee/i.test(sales),
    "employee accounts are blocked from organization creation at RLS level");
}

const stockActions = read("src/app/app/actions.ts");
if (stockActions) {
  const movementAction = stockActions.slice(
    stockActions.indexOf("export async function recordStockMovement"),
    stockActions.indexOf("export async function saveEmployee")
  );
  check(movementAction.includes('!["in","out"].includes(input.movementType)') &&
    !movementAction.includes('!["in","out","adjustment"].includes(input.movementType)'),
    "server action rejects stock adjustments until the guarded RPC migration is verified");
}

const adjustment = read("supabase/migrations/20261231044409_stock_adjustment_manager_guard.sql");
const stockUI = read("src/app/app/stok/StockWorkspace.tsx");
if (adjustment && stockUI) {
  check(adjustment.includes("p_movement_type is null") &&
    adjustment.includes("array['owner','admin','manager']") &&
    adjustment.includes("function private.record_stock_movement") && adjustment.includes("security invoker") &&
    !stockUI.includes('<option value="adjustment">'),
    "stock adjustment remains hidden until the guarded RPC migration is verified as applied");
}

const employeePortalMigration = read("supabase/migrations/20261231044405_employee_self_service_portal.sql");
check(Boolean(employeePortalMigration), "applied employee self-service migration is present in source control");
if (employeePortalMigration) {
  const activeEmployeeChecks = employeePortalMigration.split("private.is_active_employee()").length - 1;
  check(employeePortalMigration.includes("m.status = 'active'") &&
    employeePortalMigration.includes("m.role = 'staff'") &&
    employeePortalMigration.includes("auth.jwt() -> 'app_metadata' ->> 'account_type'") &&
    activeEmployeeChecks >= 7,
    "employee self-service RPCs require an enabled employee with active staff membership and trusted app metadata");
}
const identity = read("supabase/migrations/20261231044333_employee_auth_identity.sql");
const employeeAuthEdge = read("supabase/functions/employee-auth-admin/index.ts");
check(Boolean(identity), "applied employee identity migration is present in source control");
if (identity) {
  const auditTableCount = identity.split("create table if not exists public.employee_auth_audit").length - 1;
  check(identity.includes("auth_user_id") && identity.includes("employee_auth_audit") &&
    identity.includes("employee_code_login_format") && identity.includes("{0,59}$") &&
    auditTableCount === 1 &&
    employeeAuthEdge?.includes('app_metadata: { account_type: "employee" }'),
    "employee identity migration has employee-code constraints, one audit table, and trusted app metadata");
}
const portalSelfService = read("supabase/migrations/20261231044405_employee_self_service_portal.sql");
if (portalSelfService) {
  check(portalSelfService.includes("(select auth.uid())") && portalSelfService.includes("security definer") &&
    portalSelfService.includes("employee_check_in") && portalSelfService.includes("employee_request_leave"),
    "employee self-service RPCs resolve identity from auth.uid()");
  check(/employees_inactive_login_disabled/.test(portalSelfService),
    "inactive employees cannot retain enabled login access");
}
const hrisAttendance = read("supabase/migrations/20261231044329_hris_attendance_leave_foundation.sql");
check(Boolean(hrisAttendance), "applied HRIS attendance migration is present in source control");
if (hrisAttendance) {
  check(hrisAttendance.includes("enable row level security") && hrisAttendance.includes("private.has_org_role"),
    "attendance and leave tables enforce RLS and organization roles");
}

const migrationsDirSelfService = path.join(root, "supabase/migrations");
if (fs.existsSync(migrationsDirSelfService)) {
  const names = fs.readdirSync(migrationsDirSelfService);
  const stale = [
    "20261229170000_guided_tour_progress.sql",
    "20261229170210_tighten_org_employee_rpc_access.sql",
    "20261229171000_inventory_payroll_operations.sql",
    "20261229171100_payroll_atomic_create.sql",
    "20261229180000_hr_compensation_payroll_components.sql",
    "20261230100000_master_admin_donation_controls.sql",
    "20261230120000_harden_master_admin_rpc_wrappers.sql"
  ];
  check(!stale.some((name) => names.includes(name)),
    "source migration filenames do not duplicate already-applied Supabase versions");
}

const appActionsSelfService = read("src/app/app/actions.ts");
if (appActionsSelfService?.includes("export async function deleteDonationDestination")) {
  const deletion = appActionsSelfService.slice(appActionsSelfService.indexOf("export async function deleteDonationDestination"));
  const editing = appActionsSelfService.slice(appActionsSelfService.indexOf("export async function updateDonationDestination"));
  check(deletion.includes('rpc("is_current_user_master_admin")') && deletion.includes('.from("donation_destinations").delete()'),
    "payment destination deletion is Master Admin guarded");
  check(editing.includes('rpc("is_current_user_master_admin")') && editing.includes('.from("donation_destinations").update('),
    "payment destination editing is Master Admin guarded");
}
if (appActionsSelfService?.includes('signOut({ scope: "global" })')) {
  check(true, "member settings can revoke all active auth sessions");
}
const paymentCardSelfService = read("src/app/app/master-admin/DonationDestinationCard.tsx");
if (paymentCardSelfService) {
  check(paymentCardSelfService.includes("window.confirm") && paymentCardSelfService.includes("deleteDonationDestination"),
    "payment destination deletion requires an explicit user confirmation");
}
const settingsPageSelfService = read("src/app/app/pengaturan/page.tsx");
const settingsUISelfService = read("src/app/app/pengaturan/SettingsWorkspace.tsx");
if (settingsPageSelfService && settingsUISelfService) {
  check(settingsPageSelfService.includes('auth.getUser()') && settingsPageSelfService.includes("SettingsWorkspace"),
    "member settings require an authenticated session");
  check(settingsUISelfService.includes("natuserp-theme") && settingsUISelfService.includes("natuserp-language"),
    "theme and language preferences are stored locally per device");
  check(settingsUISelfService.includes("sendMemberPasswordReset") && settingsUISelfService.includes("updateMemberProfile"),
    "member profile and password recovery controls are wired to server actions");
}

const payrollTransitionActions = read("src/app/app/actions.ts");
if (payrollTransitionActions) {
  const transition = payrollTransitionActions.slice(
    payrollTransitionActions.indexOf("export async function transitionPayroll"),
    payrollTransitionActions.indexOf("export async function saveDonationDestination")
  );
  check(transition.includes('status === "approved" ? "draft" : "approved"') &&
    transition.includes('.eq("status",expectedPreviousStatus)') &&
    transition.includes('[ "owner", "admin" ]') === false &&
    transition.includes('["owner","admin"]'),
    "payroll status transitions are sequential and restricted to owner/admin");
}

const appActions = read("src/app/app/actions.ts");
if (appActions?.includes("export async function deleteDonationDestination")) {
  const deletion = appActions.slice(appActions.indexOf("export async function deleteDonationDestination"));
  const editing = appActions.slice(appActions.indexOf("export async function updateDonationDestination"));
  check(deletion.includes('rpc("is_current_user_master_admin")') && deletion.includes('.from("donation_destinations").delete()'),
    "payment destination deletion is Master Admin guarded");
  check(editing.includes('rpc("is_current_user_master_admin")') && editing.includes('.from("donation_destinations").update('),
    "payment destination editing is Master Admin guarded");
}
if (appActions?.includes('signOut({ scope: "global" })')) {
  check(true, "member settings can revoke all active auth sessions");
}
const workspaceHome = read("src/app/app/page.tsx");
const affiliateBox = read("src/app/app/AffiliateLinkBox.tsx");
const affiliateRoute = read("src/app/api/affiliate/recognize/route.ts");
const affiliateAccounts = read("src/lib/affiliate/accounts.ts");
if (workspaceHome && affiliateBox && affiliateRoute && affiliateAccounts) {
  check(workspaceHome.includes("<AffiliateLinkBox />") &&
    !workspaceHome.includes("https://fixkembalian.pages.dev"),
    "workspace home replaces FixKembalian cross-promotion with the NatusERP affiliate link intake");
  check(affiliateRoute.includes('supabase.auth.getUser()') &&
    affiliateRoute.includes('account_type==="employee"') &&
    affiliateRoute.includes("resolveAffiliateMarketplace"),
    "affiliate recognition endpoint requires an authenticated member session");
  check(affiliateAccounts.includes('shopee:{affiliateId:"11393331057"') &&
    affiliateAccounts.includes('blibli:{affiliateId:"6a7b694de0bc110921e8e46a"') &&
    affiliateAccounts.includes('lazada:{affiliateId:"493630302"') &&
    !affiliateAccounts.includes("7719901176270963732"),
    "affiliate registry pins the three approved NatusERP marketplace accounts");
  check(affiliateBox.includes("/api/affiliate/recognize") &&
    affiliateRoute.includes("resolveAffiliateMarketplace") &&
    affiliateAccounts.includes('"s.shopee.co.id"') &&
    affiliateAccounts.includes('"s.blibli.com"') &&
    affiliateAccounts.includes('"s.lazada.co.id"') &&
    affiliateRoute.includes("generateShopeeAffiliateUrl") &&
    affiliateRoute.includes("generateBlibliAffiliateUrl") &&
    affiliateRoute.includes("generateLazadaAffiliateUrl"),
    "affiliate intake supports only the three allowlisted marketplace generators");
}
const paymentCard = read("src/app/app/master-admin/DonationDestinationCard.tsx");
if (paymentCard) {
  check(paymentCard.includes("window.confirm") && paymentCard.includes("deleteDonationDestination"),
    "payment destination deletion requires an explicit user confirmation");
}
const settingsPage = read("src/app/app/pengaturan/page.tsx");
const settingsUI = read("src/app/app/pengaturan/SettingsWorkspace.tsx");
if (settingsPage && settingsUI) {
  check(settingsPage.includes('auth.getUser()') && settingsPage.includes("SettingsWorkspace"),
    "member settings require an authenticated session");
  check(settingsUI.includes("natuserp-theme") && settingsUI.includes("natuserp-language"),
    "theme and language preferences are stored locally per device");
  check(settingsUI.includes("sendMemberPasswordReset") && settingsUI.includes("updateMemberProfile"),
    "member profile and password recovery controls are wired to server actions");
}

if (appActions?.includes("export async function updateMemberProfile")) {
  const profileAction = appActions.slice(appActions.indexOf("export async function updateMemberProfile"));
  const resetAction = appActions.slice(appActions.indexOf("export async function sendMemberPasswordReset"));
  check(profileAction.includes('user.app_metadata?.account_type === "employee"') &&
    resetAction.includes('user.app_metadata?.account_type === "employee"'),
    "member profile and password reset actions reject employee accounts");
}
const globalStyles = read("src/app/globals.css");
if (globalStyles) check(globalStyles.includes("Keep the expanded mobile navigation usable") &&
  globalStyles.includes("overflow-x:auto"),
  "mobile workspace navigation remains scrollable with expanded member tools");

const employeeMemberGuardIntegration = read("supabase/migrations/20261231044411_employee_member_access_guard.sql");
if (employeeMemberGuardIntegration) {
  const blockedHelpers = employeeMemberGuardIntegration.split("<> 'employee'").length - 1;
  check(employeeMemberGuardIntegration.includes("private.has_org_role(target_org uuid, allowed_roles text[])") &&
    employeeMemberGuardIntegration.includes("private.is_org_member(target_org uuid)") &&
    employeeMemberGuardIntegration.includes("auth.jwt() -> 'app_metadata' ->> 'account_type'") &&
    blockedHelpers === 2,
    "employee accounts are denied broad member RLS helpers until job-based RBAC is implemented");
}
const salesAuditExecuteGuard = read("supabase/migrations/20270102062926_revoke_sales_audit_trigger_execute.sql");
if (salesAuditExecuteGuard) {
  check(salesAuditExecuteGuard.includes("revoke all on function private.write_sales_audit() from public, anon, authenticated"),
    "sales audit trigger function cannot be invoked directly by API roles");
}

const branchFoundation = read("supabase/migrations/20270102074913_multibranch_access_control_foundation.sql");
const branchSales = read("supabase/migrations/20270102074927_branch_aware_sales_and_stock_rpcs.sql");
const branchHris = read("supabase/migrations/20270102075028_hris_branch_snapshot_enforcement.sql");
const branchPayroll = read("supabase/migrations/20270102085552_enforce_payroll_employee_org_branch_consistency.sql");
const branchSaleItems = read("supabase/migrations/20270102085940_scope_sale_items_select_to_branch_access.sql");
const branchPolicySplit = read("supabase/migrations/20270102190423_split_branch_assignment_rls_policies.sql");
check(Boolean(branchFoundation && branchSales && branchHris && branchPayroll && branchSaleItems && branchPolicySplit),
  "multi-branch foundation, sales/stock, HRIS, payroll, sale-item and policy-split migrations are present");
if (branchFoundation && branchSales && branchHris && branchPayroll && branchSaleItems && branchPolicySplit) {
  check(branchFoundation.includes("private.has_branch_access(target_org uuid,target_branch uuid,allowed_roles text[])") &&
    branchFoundation.includes("m.role=any(allowed_roles)") &&
    branchFoundation.includes("a.branch_id=target_branch") &&
    branchFoundation.includes("account_type'),'')<>'employee'"),
    "branch access helper requires active organization role, branch assignment and excludes employee identities");
  check(branchFoundation.includes("create policy products_select_branch") &&
    branchFoundation.includes("create policy sales_select_branch") &&
    branchFoundation.includes("create policy stock_movements_select_branch") &&
    branchFoundation.includes("create policy branches_select_member"),
    "product, sales, stock movement and branch reads are scoped by branch access");
  check(branchSales.includes("Not authorized for this branch") &&
    branchSales.includes("Only Owner, Admin, or assigned Manager can adjust stock") &&
    branchSales.includes("Insufficient stock") &&
    branchSales.includes("p_branch_id uuid"),
    "sales and stock RPCs enforce branch authorization, guarded adjustment and stock sufficiency");
  check(branchHris.includes("HRIS branch must match employee branch") &&
    /before insert or update of employee_id,\s*organization_id,\s*branch_id/.test(branchHris),
    "attendance and leave records snapshot the employee's assigned branch");
  check(branchPayroll.includes("Payroll run and employee must belong to the same organization") &&
    branchPayroll.includes("new.branch_id := v_branch") &&
    branchPayroll.includes("before insert or update of employee_id, payroll_run_id, branch_id"),
    "payroll items enforce organization consistency and employee branch snapshots");
  check(branchSaleItems.includes("sale_items_select_branch") &&
    branchSaleItems.includes("private.has_branch_access"),
    "sale item reads inherit access from the parent sale's branch");
  check(branchPolicySplit.includes("drop policy if exists branch_assignments_manage") &&
    branchPolicySplit.includes("for insert to authenticated") &&
    branchPolicySplit.includes("for update to authenticated") &&
    branchPolicySplit.includes("for delete to authenticated") &&
    !/\bfor all\b/i.test(branchPolicySplit.replace(/--.*$/gm, "")),
    "branch assignment management uses separate INSERT, UPDATE and DELETE policies without a duplicate SELECT policy");
}


const hrOperationalScope = read("supabase/migrations/20270102190917_exclude_hr_from_operational_branch_data.sql");
if (hrOperationalScope) {
  check(hrOperationalScope.includes("products_select_branch") &&
    hrOperationalScope.includes("stock_movements_select_branch") &&
    hrOperationalScope.includes("sales_select_branch") &&
    hrOperationalScope.includes("sale_items_select_branch") &&
    !hrOperationalScope.includes("'hr'"),
    "HR can retain organization-wide HRIS/branch access without reading operational products, stock, sales or sale items");
}

const dashboardRbac = read("src/app/app/page.tsx");
const salesBranchPage = read("src/app/app/penjualan/page.tsx");
const stockBranchPage = read("src/app/app/stok/page.tsx");
if (dashboardRbac && salesBranchPage && stockBranchPage) {
  check(dashboardRbac.includes('const canSeeOperational = ["owner", "admin", "manager", "staff"].includes(activeRole)') &&
    dashboardRbac.includes('{canSeeOperational && <section className="menu-section" id="penjualan">') &&
    dashboardRbac.includes('{canSeeHris && <section className="menu-section" id="karyawan">') &&
    dashboardRbac.includes("const visibleMenuItems = menuItems.filter") && dashboardRbac.includes("{visibleMenuItems.map"),
    "dashboard hides operational modules from HR and hides HRIS modules from Manager/Staff");
  check(salesBranchPage.includes('membership.role === "hr"') &&
    salesBranchPage.includes('name="branch"') &&
    salesBranchPage.includes("branches?.some"),
    "Sales page blocks HR and validates branch selection against RLS-visible branches");
  check(stockBranchPage.includes('member.role==="hr"') &&
    stockBranchPage.includes('name="branch"') &&
    stockBranchPage.includes("branches?.some"),
    "Stock page blocks HR and validates branch selection against RLS-visible branches");
}

const branchAdminActions = read("src/app/app/organization-actions.ts");
const branchAdminUi = read("src/app/app/pengaturan/BranchAccessManagement.tsx");
const memberProfilePolicy = read("supabase/migrations/20270102191450_profiles_select_org_admin_members.sql");
if (branchAdminActions && branchAdminUi && memberProfilePolicy) {
  check(branchAdminActions.includes("assignMemberToBranch") &&
    branchAdminActions.includes("removeMemberFromBranch") &&
    branchAdminActions.includes("createBranch") &&
    branchAdminActions.includes('["owner","admin","hr"]') &&
    branchAdminActions.includes('["manager","staff"]') &&
    branchAdminActions.includes('from("employees")'),
    "branch management actions validate organization roles, Manager/Staff membership and exclude employee identities");
  check(branchAdminUi.includes("assignMemberToBranch") &&
    branchAdminUi.includes("removeMemberFromBranch") &&
    branchAdminUi.includes("createBranch"),
    "organization settings expose branch creation and Manager/Staff assignment controls");
  check(memberProfilePolicy.includes("profiles_select_org_admin_members") &&
    memberProfilePolicy.includes("array['owner','admin','hr']") &&
    memberProfilePolicy.includes("target_member.status = 'active'"),
    "only active organization Owner/Admin/HR can read member names for branch assignment");
}

const mergedProfilePolicy = read("supabase/migrations/20270102191714_merge_profiles_select_policy.sql");
if (mergedProfilePolicy) {
  check(mergedProfilePolicy.includes("drop policy if exists profiles_select_org_admin_members") &&
    mergedProfilePolicy.includes("create policy profiles_select_own") &&
    mergedProfilePolicy.includes("id = (select auth.uid())") &&
    mergedProfilePolicy.includes("array['owner','admin','hr']"),
    "profile self-read and authorized organization directory access share one SELECT policy");
}

const workspaceSafeAreaCss = read("src/app/globals.css");
const landingSafeAreaCss = read("src/app/landing.css");
if (workspaceSafeAreaCss && landingSafeAreaCss) {
  check(workspaceSafeAreaCss.includes("env(safe-area-inset-top)") &&
    workspaceSafeAreaCss.includes("env(safe-area-inset-bottom)") &&
    workspaceSafeAreaCss.includes(".nav{position:fixed") &&
    workspaceSafeAreaCss.includes(".mode-error-toast{position:fixed") &&
    landingSafeAreaCss.includes("env(safe-area-inset-top)"),
    "PWA workspace, authentication, landing page, bottom navigation and toast respect Android safe-area insets");
}

const employeePayrollSlips = read("supabase/migrations/20270102190756_employee_payroll_self_service.sql");
const employeePayrollUI = read("src/app/app/me/EmployeePortal.tsx");
if (employeePayrollSlips && employeePayrollUI) {
  check(employeePayrollSlips.includes("private.is_active_employee()") &&
    employeePayrollSlips.includes("r.status = 'paid'") &&
    employeePayrollSlips.includes("e.auth_user_id = (select auth.uid())") &&
    employeePayrollSlips.includes("i.net_amount") &&
    !employeePayrollSlips.includes("total_amount"),
    "employee payroll slip RPC returns only the authenticated employee's own paid slip and never the organization payroll total");
  check(employeePayrollUI.includes("net_amount") && !employeePayrollUI.includes("total_amount"),
    "employee payroll UI exposes take-home pay without an organization-wide payroll total");
}

const employeePortalUI = read("src/app/app/me/EmployeePortal.tsx");
if (employeePortalUI) {
  check(employeePortalUI.includes('aria-label="Navigasi portal karyawan"') &&
    employeePortalUI.includes('id="kehadiran"') && employeePortalUI.includes('id="pengajuan"') &&
    employeePortalUI.includes('id="riwayat"') && employeePortalUI.includes('id="profil"'),
    "employee portal exposes dedicated mobile navigation for attendance, leave, history and profile");
  check(employeePortalUI.includes("employeeCheckIn") && employeePortalUI.includes("employeeCheckOut") &&
    employeePortalUI.includes("employeeRequestLeave") && employeePortalUI.includes("router.refresh()"),
    "employee self-service controls call authenticated server actions and refresh after success");
  check(employeePortalUI.includes('min={today}') && employeePortalUI.includes('ends<starts') &&
    employeePortalUI.includes('Pengajuan tidak otomatis disetujui'),
    "employee leave form blocks past dates and reversed ranges and clarifies HR approval");
  check(employeePortalUI.includes("profile.phone") && employeePortalUI.includes("profile.joined_on") &&
    employeePortalUI.includes("profile.job_title"),
    "employee portal displays personal work profile details without exposing other employees");
}

const organizationContext = read("src/app/app/organization-context.ts");
const organizationActions = read("src/app/app/organization-actions.ts");
if (organizationContext && organizationActions) {
  check(organizationContext.includes("ACTIVE_ORGANIZATION_COOKIE") &&
    organizationContext.includes("memberships.find") &&
    organizationContext.includes("item.organization_id === requestedId"),
    "selected organization cookie is resolved only against active memberships");
  check(organizationActions.includes('.eq("organization_id",organizationId)') &&
    organizationActions.includes('.eq("user_id",user.id)') &&
    organizationActions.includes('.eq("status","active")') &&
    organizationActions.includes("httpOnly:true") &&
    organizationActions.includes('sameSite:"lax"'),
    "organization switch action verifies active membership before setting an HTTP-only cookie");
}
for (const page of ["src/app/app/page.tsx","src/app/app/penjualan/page.tsx","src/app/app/stok/page.tsx","src/app/app/karyawan/page.tsx","src/app/app/absensi/page.tsx","src/app/app/payroll/page.tsx"]) {
  const source = read(page);
  if (source) check(source.includes("getOrganizationContext") && !/(?:memberships|members|ms)\?\.\[0\]/.test(source),
    page + " uses validated selected-organization context rather than first membership");
}

const retiredSmartLink = read("supabase/migrations/20261231044413_retire_legacy_smart_link_rpcs.sql");
if (retiredSmartLink) {
  check(retiredSmartLink.includes("revoke all on function public.create_affiliate_smart_link") &&
    retiredSmartLink.includes("from public, anon, authenticated") &&
    retiredSmartLink.includes("revoke all on function public.resolve_affiliate_smart_link") &&
    !/drop\s+table/i.test(retiredSmartLink),
    "legacy Smart Link RPCs are disabled without deleting historical rows");
}

for (const page of ["src/app/app/penjualan/page.tsx","src/app/app/stok/page.tsx","src/app/app/karyawan/page.tsx","src/app/app/absensi/page.tsx","src/app/app/payroll/page.tsx"]) {
  const source = read(page);
  if (source) check(source.includes('user.app_metadata?.account_type === "employee"') || source.includes('user.app_metadata?.account_type==="employee"'),
    page + " redirects internal employee identities to the dedicated self-service portal");
}


const affiliateRouteHardening = read("src/app/api/affiliate/recognize/route.ts");
if (affiliateRouteHardening) {
  check(affiliateRouteHardening.includes('url.pathname==="/an_redir"') &&
    affiliateRouteHardening.includes('url.searchParams.get("affiliate_id")==="11393331057"') &&
    affiliateRouteHardening.includes("generateBlibliAffiliateUrl") &&
    affiliateRouteHardening.includes("generateLazadaAffiliateUrl"),
    "marketplace recognition retains Shopee affiliate validation and separate Blibli/Lazada generation paths");
}

const blibliGenerator = read("src/lib/affiliate/blibli-url.mjs");
const blibliMigration = read("supabase/migrations/20261231084627_blibli_affiliate_generated_url.sql");
if (blibliGenerator && blibliMigration && affiliateRoute) {
  check(blibliGenerator.includes("new URL(input.trim())") &&
    blibliGenerator.includes("url.searchParams") &&
    blibliGenerator.includes('hostname !== "blibli.com"') &&
    blibliGenerator.includes('hostname !== "www.blibli.com"') &&
    blibliGenerator.includes('utm_campaign", "product_share"') &&
    blibliGenerator.includes('utm_medium", "aff_" + AFFILIATE_ID'),
    "Blibli generator parses product URLs, preserves non-UTM parameters and applies the fixed affiliate tracking format");
  check(blibliMigration.includes("generated_url text") &&
    blibliMigration.includes("member_id uuid generated always as (created_by)") &&
    blibliMigration.includes("affiliate_smart_links_insert_own") &&
    blibliMigration.includes("private.is_org_member(organization_id)"),
    "Blibli link history persists generated URL and authenticated member identity under organization RLS");
  check(affiliateRoute.includes('.from("affiliate_smart_links").insert(') &&
    affiliateRoute.includes("created_by:user.id") &&
    affiliateRoute.includes("organization_id:organization.id"),
    "Blibli generation saves original and generated URLs under the authenticated member and active organization");
}

const shopeeGenerator = read("src/lib/affiliate/shopee-url.mjs");
if (shopeeGenerator) {
  check(shopeeGenerator.includes("https://s.shopee.co.id/an_redir") &&
    shopeeGenerator.includes("encodeURIComponent(url.toString())") &&
    shopeeGenerator.includes("affiliate_id=${AFFILIATE_ID}") &&
    shopeeGenerator.includes("buildSubId(memberId)") &&
    !shopeeGenerator.includes("uls_trackid:") &&
    !shopeeGenerator.includes("utm_term:"),
    "Shopee generator uses the documented redirect wrapper and does not fabricate dynamic tracking tokens");
}
if (affiliateRouteHardening) {
  check(affiliateRouteHardening.includes('url.pathname==="/an_redir"') &&
    affiliateRouteHardening.includes('url.searchParams.get("affiliate_id")==="11393331057"') &&
    affiliateRouteHardening.includes('url.searchParams.get("sub_id")') &&
    affiliateRouteHardening.includes('url.searchParams.get("utm_medium")==="aff_6a7b694de0bc110921e8e46a"') &&
    affiliateRouteHardening.includes('url.searchParams.get("sub_aff_id")==="493630302"') &&
    affiliateRouteHardening.includes('url.searchParams.get("sub_id1")==="NatusERP"'),
    "Shopee recognition accepts official affiliate redirect links with affiliate ID and Sub ID");
}

const employeeActions = read("src/app/app/actions.ts");
if (employeeActions) {
  check(employeeActions.includes("!/^\\d{4}-\\d{2}-\\d{2}$/.test(input.joinedOn)"),
    "employee join date validation accepts ISO YYYY-MM-DD values");
}

const voidSaleScope = read("src/app/app/actions.ts");
if (voidSaleScope) {
  const voidAction = voidSaleScope.slice(
    voidSaleScope.indexOf("export async function voidSale"),
    voidSaleScope.indexOf("export async function saveProduct")
  );
  check(voidAction.includes('.eq("id", saleId)') &&
    voidAction.includes('.eq("organization_id", organizationId)') &&
    voidAction.includes('if (scopeError || !scopedSale)') &&
    voidAction.includes('supabase.rpc("void_sale"'),
    "void sale action scopes the requested transaction to the active organization before the database RPC");
}

console.log(`Security regression checks: ${passed} passed.`);
