// Shared helpers to surface expired/revoked mailbox grants on
// connected_email_accounts instead of silently logging a warning.

export function isAuthFailure(status: number, bodyText = ""): boolean {
  if (status === 401 || status === 403) return true;
  return /invalid_grant|authentication_error|expired or revoked/i.test(bodyText);
}

export async function markAccountAuthFailure(
  supabaseAdmin: any,
  accountId: string,
  message: string,
) {
  try {
    await supabaseAdmin
      .from("connected_email_accounts")
      .update({
        needs_reauth: true,
        sync_error: message.substring(0, 500),
        sync_error_at: new Date().toISOString(),
      })
      .eq("id", accountId);
  } catch (e) {
    console.error("Failed to flag account for reconnect:", e);
  }
}

export async function clearAccountAuthFailure(supabaseAdmin: any, accountId: string) {
  try {
    await supabaseAdmin
      .from("connected_email_accounts")
      .update({ needs_reauth: false, sync_error: null, sync_error_at: null })
      .eq("id", accountId);
  } catch {
    /* non-fatal */
  }
}
