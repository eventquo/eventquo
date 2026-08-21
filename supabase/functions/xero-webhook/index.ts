// Xero webhook receiver. Verifies the HMAC signature, then refreshes affected records.
import { adminClient } from "../_shared/xero.ts";

async function verifySignature(rawBody: string, signature: string | null): Promise<boolean> {
  const key = Deno.env.get("XERO_WEBHOOK_KEY");
  if (!key || !signature) return false;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(rawBody));
  const expected = btoa(String.fromCharCode(...new Uint8Array(sig)));
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  const rawBody = await req.text();
  const valid = await verifySignature(rawBody, req.headers.get("x-xero-signature"));
  if (!valid) return new Response("Unauthorized", { status: 401 });

  // Xero requires a 200 within 5 seconds — acknowledge first, work after.
  try {
    const payload = JSON.parse(rawBody || "{}");
    const events = payload?.events || [];
    if (events.length) {
      const supabase = adminClient();
      const tenantIds = [...new Set(events.map((e: any) => e.tenantId).filter(Boolean))];
      const { data: conns } = await supabase
        .from("org_xero_connections").select("org_id, tenant_id").in("tenant_id", tenantIds as string[]);

      for (const conn of conns || []) {
        fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/xero-sync-pull`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          },
          body: JSON.stringify({ org_id: conn.org_id, scope: "invoices", internal: true }),
        }).catch(() => {});
      }
    }
  } catch (err) {
    console.error("xero-webhook processing error:", err);
  }

  return new Response(null, { status: 200 });
});
