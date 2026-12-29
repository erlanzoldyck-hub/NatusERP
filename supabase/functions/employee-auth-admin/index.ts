import { createClient } from "npm:@supabase/supabase-js@2.89.0";

type Operation = "provision" | "reset" | "disable" | "enable";
type RequestBody = { operation?: Operation; organizationId?: string; employeeId?: string; password?: string };

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

async function employeeLoginEmail(orgSlug: string, employeeCode: string) {
  const bytes = new TextEncoder().encode(orgSlug.trim().toLowerCase() + ":" + employeeCode.trim().toUpperCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
  return "emp-" + hash + "@employees.natuserp.invalid";
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return json({ error: "Authentication required." }, 401);

  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body." }, 400);
  }

  const operation = body?.operation;
  const organizationId = body?.organizationId;
  const employeeId = body?.employeeId;
  const password = body?.password;
  if (!["provision", "reset", "disable", "enable"].includes(String(operation)) ||
      !isUuid(organizationId) || !isUuid(employeeId)) {
    return json({ error: "Invalid employee account request." }, 400);
  }
  if ((operation === "provision" || operation === "reset") &&
      (typeof password !== "string" || password.length < 12 || password.length > 128)) {
    return json({ error: "Password must contain 12–128 characters." }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Employee account service is not configured." }, 503);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid or expired session." }, 401);
  const actorId = authData.user.id;

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: membership, error: membershipError } = await admin
    .from("organization_members")
    .select("role")
    .eq("organization_id", organizationId)
    .eq("user_id", actorId)
    .eq("status", "active")
    .maybeSingle();
  if (membershipError) return json({ error: "Unable to verify organization permissions." }, 500);
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return json({ error: "Only organization Owner or Admin can manage employee login." }, 403);
  }

  const { data: employee, error: employeeError } = await admin
    .from("employees")
    .select("id,employee_code,full_name,employment_status,auth_user_id,auth_enabled")
    .eq("id", employeeId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (employeeError) return json({ error: "Unable to load employee account." }, 500);
  if (!employee) return json({ error: "Employee not found in this organization." }, 404);
  if (!employee.employee_code || !/^[A-Z0-9][A-Z0-9._-]{0,59}$/.test(employee.employee_code.trim().toUpperCase())) {
    return json({ error: "Set an employee ID before creating login access." }, 409);
  }

  const { data: organization, error: organizationError } = await admin
    .from("organizations")
    .select("slug")
    .eq("id", organizationId)
    .maybeSingle();
  if (organizationError || !organization?.slug) return json({ error: "Organization login code is unavailable." }, 500);

  if (operation === "provision" && !["active", "contract"].includes(employee.employment_status)) {
    return json({ error: "Only active or contract employees can receive login access." }, 409);
  }
  if (operation === "provision" && employee.auth_user_id) {
    return json({ error: "Employee already has a login account. Use reset password or enable access." }, 409);
  }
  if (operation !== "provision" && !employee.auth_user_id) {
    return json({ error: "Employee login has not been created." }, 409);
  }

  if (operation === "provision") {
    const email = await employeeLoginEmail(organization.slug, employee.employee_code);
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: employee.full_name },
      app_metadata: { account_type: "employee" },
    });
    if (createError || !created.user) return json({ error: "Employee login could not be created. Check that the employee ID is unique." }, 409);

    const { data: updated, error: updateError } = await admin
      .from("employees")
      .update({ auth_user_id: created.user.id, auth_enabled: true })
      .eq("id", employeeId)
      .eq("organization_id", organizationId)
      .is("auth_user_id", null)
      .select("id")
      .maybeSingle();
    if (updateError || !updated) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: "Employee account linking failed. No login account was retained." }, 409);
    }
    const { error: membershipInsertError } = await admin.from("organization_members").insert({
      organization_id: organizationId, user_id: created.user.id, role: "staff", status: "active",
    });
    if (membershipInsertError) {
      await admin.from("employees").update({ auth_user_id: null, auth_enabled: false })
        .eq("id", employeeId).eq("organization_id", organizationId);
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: "Employee workspace membership could not be created. Login account was rolled back." }, 409);
    }
  } else if (operation === "reset") {
    if (!employee.auth_enabled) return json({ error: "Enable employee access before resetting its password." }, 409);
    const { error: resetError } = await admin.auth.admin.updateUserById(employee.auth_user_id, { password });
    if (resetError) return json({ error: "Password reset failed." }, 500);
  } else if (operation === "disable") {
    const { error: banError } = await admin.auth.admin.updateUserById(employee.auth_user_id, { ban_duration: "876000h" });
    if (banError) return json({ error: "Employee login could not be disabled." }, 500);
    const { error: updateError } = await admin.from("employees")
      .update({ auth_enabled: false }).eq("id", employeeId).eq("organization_id", organizationId);
    if (updateError) {
      await admin.auth.admin.updateUserById(employee.auth_user_id, { ban_duration: "none" });
      return json({ error: "Employee access status could not be saved." }, 500);
    }
    const { error: membershipError } = await admin.from("organization_members")
      .update({ status: "suspended" }).eq("organization_id", organizationId).eq("user_id", employee.auth_user_id);
    if (membershipError) {
      await admin.from("employees").update({ auth_enabled: true }).eq("id", employeeId).eq("organization_id", organizationId);
      await admin.auth.admin.updateUserById(employee.auth_user_id, { ban_duration: "none" });
      return json({ error: "Employee workspace access could not be suspended." }, 500);
    }
    await admin.auth.admin.signOut(employee.auth_user_id, "global");
  } else if (operation === "enable") {
    if (!["active", "contract"].includes(employee.employment_status)) {
      return json({ error: "Inactive employees cannot be enabled." }, 409);
    }
    const { error: unbanError } = await admin.auth.admin.updateUserById(employee.auth_user_id, { ban_duration: "none" });
    if (unbanError) return json({ error: "Employee login could not be enabled." }, 500);
    const { error: updateError } = await admin.from("employees")
      .update({ auth_enabled: true }).eq("id", employeeId).eq("organization_id", organizationId);
    if (updateError) {
      await admin.auth.admin.updateUserById(employee.auth_user_id, { ban_duration: "876000h" });
      return json({ error: "Employee access status could not be saved." }, 500);
    }
    const { error: membershipError } = await admin.from("organization_members")
      .update({ status: "active" }).eq("organization_id", organizationId).eq("user_id", employee.auth_user_id);
    if (membershipError) {
      await admin.from("employees").update({ auth_enabled: false }).eq("id", employeeId).eq("organization_id", organizationId);
      await admin.auth.admin.updateUserById(employee.auth_user_id, { ban_duration: "876000h" });
      return json({ error: "Employee workspace access could not be enabled." }, 500);
    }
  }

  const action = operation === "provision" ? "provisioned" :
    operation === "reset" ? "password_reset" : operation === "disable" ? "disabled" : "enabled";
  const { error: auditError } = await admin.from("employee_auth_audit").insert({
    organization_id: organizationId, employee_id: employeeId, actor_id: actorId, action,
  });
  if (auditError) return json({ error: "Account action completed but audit logging failed. Contact support before retrying." }, 500);

  return json({
    ok: true,
    operation,
    employeeCode: employee.employee_code,
    organizationSlug: organization.slug,
    message: operation === "provision" ? "Employee login created." :
      operation === "reset" ? "Employee password reset. Existing sessions were signed out." :
      operation === "disable" ? "Employee login disabled." : "Employee login enabled.",
  });
});
