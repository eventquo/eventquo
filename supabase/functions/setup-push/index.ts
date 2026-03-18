import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response(null, { headers: corsHeaders });

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  // Check if keys already exist
  const { data: existing } = await supabaseAdmin
    .from("push_vapid_keys")
    .select("public_key")
    .eq("id", 1)
    .maybeSingle();

  if (existing?.public_key) {
    return new Response(
      JSON.stringify({ public_key: existing.public_key }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  // Generate ECDSA P-256 key pair for VAPID
  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );

  // Export as JWK
  const privateJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);
  const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);

  // Convert public key to base64url-encoded raw format for applicationServerKey
  // The raw public key is the x and y coordinates concatenated with 0x04 prefix
  const xBytes = base64urlToBytes(publicJwk.x!);
  const yBytes = base64urlToBytes(publicJwk.y!);
  const rawPublic = new Uint8Array(65);
  rawPublic[0] = 0x04;
  rawPublic.set(xBytes, 1);
  rawPublic.set(yBytes, 33);
  const publicKeyBase64url = bytesToBase64url(rawPublic);

  // Store in database
  const { error } = await supabaseAdmin.from("push_vapid_keys").upsert({
    id: 1,
    public_key: publicKeyBase64url,
    private_key_jwk: privateJwk,
  });

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(
    JSON.stringify({ public_key: publicKeyBase64url }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
});

function base64urlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const pad = (4 - (b64.length % 4)) % 4;
  const padded = b64 + "=".repeat(pad);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
