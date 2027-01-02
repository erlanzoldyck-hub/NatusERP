-- Trigger-only function: it must not be callable directly by API roles.
-- Existing triggers continue to invoke the function as part of the triggering statement.
revoke all on function private.write_sales_audit() from public, anon, authenticated;
