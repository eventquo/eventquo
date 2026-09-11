import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { verifySignedState } from "../_shared/signed-state.ts";

function getAppUrl(): string {
  const raw = Deno.env.get("APP_URL") || "https://app.eventquo.com";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  return `https://${raw}`;
}

function callbackUrl(appUrl: string, status: "success" | "error", message: string) {
  const target = new URL("/email-callback", appUrl);
  target.searchParams.set("status", status);
  target.searchParams.set("message", message);
  return target.toString();
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("code");
    const stateRaw = url.searchParams.get("state");
    const providerError = url.searchParams.get("error");
    const providerErrorDescription = url.searchParams.get("error_description");
    let appUrl = getAppUrl();

    if (!stateRaw) {
      return Response.redirect(callbackUrl(appUrl, "error", "The connection request expired. Please try again."), 302);
    }

    let state: Record<string, unknown>;
    try {
      state = await verifySignedState(stateRaw);
    } catch {
      return Response.redirect(callbackUrl(appUrl, "error", "The connection request is invalid or expired. Please try again."), 302);
    }
    const user_id = typeof state.user_id === "string" ? state.user_id : "";
    const provider = typeof state.provider === "string" ? state.provider : "";
    const returnOrigin = typeof state.return_origin === "string" ? state.return_origin : "";
    if (/^https:\/\/(?:app\.eventquo\.com|[a-z0-9-]+\.lovable\.app)$/i.test(returnOrigin)) {
      appUrl = new URL(returnOrigin).origin;
    }

    if (!user_id || !provider) {
      return Response.redirect(callbackUrl(appUrl, "error", "The connection request is invalid. Please try again."), 302);
    }
    if (providerError || !code) {
      const message = providerErrorDescription || (providerError === "access_denied" ? "Authorization was cancelled." : "The email provider did not authorize the connection.");
      return Response.redirect(callbackUrl(appUrl, "error", message), 302);
    }

    const NYLAS_API_KEY = Deno.env.get("NYLAS_API_KEY");
    const NYLAS_CLIENT_ID = Deno.env.get("NYLAS_CLIENT_ID");

    if (!NYLAS_API_KEY || !NYLAS_CLIENT_ID) {
      return Response.redirect(callbackUrl(appUrl, "error", "Email connections are temporarily unavailable."), 302);
    }

    const CALLBACK_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/email-oauth-callback`;

    // Exchange authorization code for a grant via Nylas v3
    const tokenRes = await fetch("https://api.us.nylas.com/v3/connect/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${btoa(`${NYLAS_CLIENT_ID}:${NYLAS_API_KEY}`)}`,
      },
      body: JSON.stringify({
        code,
        grant_type: "authorization_code",
        redirect_uri: CALLBACK_URL,
      }),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.grant_id) {
      console.error("Nylas token exchange failed:", tokenData);
      return Response.redirect(callbackUrl(appUrl, "error", tokenData?.error_description || tokenData?.message || "The provider could not complete the connection."), 302);
    }

    // Save to database using service role
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { error: upsertError } = await supabaseAdmin
      .from("connected_email_accounts")
      .upsert(
        {
          user_id,
          account_id: tokenData.grant_id,
          provider_name: provider,
          access_token: tokenData.access_token || tokenData.grant_id,
          refresh_token: tokenData.grant_id,
          email_address: tokenData.email || null,
          display_name: tokenData.email || null,
          is_active: true,
          last_sync_at: new Date().toISOString(),
        },
        { onConflict: "user_id,account_id", ignoreDuplicates: false }
      );

    if (upsertError) {
      console.error("DB upsert error:", upsertError);
      return Response.redirect(callbackUrl(appUrl, "error", "The account connected, but EventQuo could not save it. Please try again."), 302);
    }

    // Look up the freshly-inserted account row to get its internal id
    const { data: acctRow } = await supabaseAdmin
      .from("connected_email_accounts")
      .select("id")
      .eq("user_id", user_id)
      .eq("account_id", tokenData.grant_id)
      .maybeSingle();

    // Fire-and-forget: backfill last 30 days of sent mail for this account
    if (acctRow?.id) {
      const pullUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/pull-sent-mail`;
      fetch(pullUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
        },
        body: JSON.stringify({ account_id: acctRow.id, backfill_days: 30 }),
      }).catch((e) => console.warn("Backfill trigger failed (non-fatal):", e));
    }

    return Response.redirect(callbackUrl(appUrl, "success", "Email connected successfully."), 302);
  } catch (err) {
    console.error("email-oauth-callback error:", err);
    const appUrl = getAppUrl();
    return Response.redirect(callbackUrl(appUrl, "error", "EventQuo could not complete the connection. Please try again."), 302);
  }
});
