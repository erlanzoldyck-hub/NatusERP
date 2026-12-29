import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const organizationSlug = "natus-coil";
const employeeCode = "NST-001";
const expected = "ba26a49815b97946673107fa6c6d915aecf2a0fda4beb9b8abfefd5783ea4f8c";
const digest = createHash("sha256").update(organizationSlug + ":" + employeeCode, "utf8").digest("hex");
assert.equal(digest, expected, "Employee login alias hash changed unexpectedly");

const loginAction = await readFile("src/app/login/actions.ts", "utf8");
const edgeFunction = await readFile("supabase/functions/employee-auth-admin/index.ts", "utf8");
assert.match(loginAction, /organizationSlug\s*\+\s*":"\s*\+\s*employeeCode/);
assert.match(edgeFunction, /orgSlug\.trim\(\)\.toLowerCase\(\)\s*\+\s*":"\s*\+\s*employeeCode\.trim\(\)\.toUpperCase\(\)/);
console.log("PASS employee ID login hash parity");
