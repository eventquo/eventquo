// Shared Xero helpers: token refresh + authenticated API access per organization.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

export const XERO_AUTH_URL = "https://login.xero.com/identity/connect/authorize";
export const XERO_TOKEN_URL = "https://identity.xero.com/connect/token";
export const XERO_CONNECTIONS_URL = "https://api.xero.com/connections";
export const XERO_API_BASE = "https://api.xero.com/api.xro/2.0";

export const XERO_SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "email",
  "accounting.transactions",
  "accounting.contacts",
  "accounting.settings",
  "accounting.reports.read",
].join(" ");

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function adminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
}

export function xeroCredentials() {
  const clientId = Deno.env.get("XERO_CLIENT_ID");
  const clientSecret = Deno.env.get("XERO_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    throw new Error("Xero is not configured yet (missing XERO_CLIENT_ID / XERO_CLIENT_SECRET).");
  }
  return { clientId, clientSecret };
}

export function redirectUri() {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/xero-oauth-callback`;
}

export function basicAuthHeader() {
  const { clientId, clientSecret } = xeroCredentials();
  return `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
}

export interface XeroConnection {
  id: string;
  org_id: string;
  tenant_id: string | null;
  tenant_name: string | null;
  base_currency: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string | null;
  sync_mode: string;
  push_expenses: boolean;
  status: string;
  last_pull_cursor: string | null;
}

/** Load the org connection, refreshing the access token when it is close to expiry. */
export async function getLiveConnection(supabase: any, orgId: string): Promise<XeroConnection> {
  const { data: conn } = await supabase
    .from("org_xero_connections")
    .select("*")
    .eq("org_id", orgId)
    .maybeSingle();

  if (!conn) throw new Error("Xero is not connected for this organization.");
  if (!conn.refresh_token) throw new Error("Xero connection is missing its refresh token — reconnect required.");

  const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0;
  if (conn.access_token && expiresAt - Date.now() > 90_000) return conn as XeroConnection;

  // Xero rotates the refresh token on every use — persist the new pair atomically.
  const res = await fetch(XERO_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: conn.refresh_token,
    }),
  });

  const tokens = await res.json().catch(() => ({}));
  if (!res.ok) {
    await supabase
      .from("org_xero_connections")
      .update({
        status: "reconnect_required",
        last_error: `Token refresh failed: ${tokens?.error_description || tokens?.error || res.status}`,
      })
      .eq("org_id", orgId);
    throw new Error("Xero authorization expired. Please reconnect Xero in Settings → Integrations.");
  }

  const updated = {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token || conn.refresh_token,
    token_expires_at: new Date(Date.now() + (tokens.expires_in ?? 1800) * 1000).toISOString(),
    status: "connected",
    last_error: null,
  };
  await supabase.from("org_xero_connections").update(updated).eq("org_id", orgId);
  return { ...conn, ...updated } as XeroConnection;
}

export class XeroApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Call the Xero Accounting API for a connection. Path starts with "/". */
export async function xeroFetch(
  conn: XeroConnection,
  path: string,
  init: RequestInit = {},
): Promise<any> {
  if (!conn.tenant_id) throw new Error("No Xero organisation selected.");

  const res = await fetch(`${XERO_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${conn.access_token}`,
      "Xero-tenant-id": conn.tenant_id,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { raw: text };
  }

  if (!res.ok) {
    const detail =
      body?.Elements?.[0]?.ValidationErrors?.[0]?.Message ||
      body?.Message ||
      body?.Detail ||
      body?.raw ||
      `Xero request failed (${res.status})`;
    throw new XeroApiError(res.status, detail);
  }
  return body;
}

export async function logSync(
  supabase: any,
  orgId: string,
  entry: {
    entity_type: string;
    entity_id?: string | null;
    direction: string;
    status: string;
    xero_id?: string | null;
    message?: string | null;
  },
) {
  await supabase.from("xero_sync_log").insert({ org_id: orgId, ...entry });
}

/** Look up a saved mapping value, e.g. the Xero account code for a category. */
export async function getMappings(supabase: any, orgId: string) {
  const { data } = await supabase
    .from("org_xero_mappings")
    .select("mapping_type, local_id, xero_value")
    .eq("org_id", orgId);
  const map = new Map<string, string>();
  for (const m of data || []) map.set(`${m.mapping_type}:${m.local_id}`, m.xero_value);
  return {
    get: (type: string, localId = "default") => map.get(`${type}:${localId}`) || null,
  };
}
