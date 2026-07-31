// HMAC-signed OAuth state helper.
// Prevents attackers from forging the state blob to attach OAuth tokens
// to an arbitrary user_id / org_id.

const encoder = new TextEncoder();

function toBase64Url(input: string): string {
  return btoa(input).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  return atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
}

function getSecret(): string {
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret) throw new Error("State signing secret not configured");
  return secret;
}

async function importKey(usages: KeyUsage[]): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usages,
  );
}

export async function signState(payload: Record<string, unknown>): Promise<string> {
  const body = { ...payload, iat: Date.now() };
  const payloadB64 = toBase64Url(JSON.stringify(body));
  const key = await importKey(["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(String.fromCharCode(...new Uint8Array(sig)));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySignedState<T = Record<string, unknown>>(
  state: string,
  maxAgeMs = 30 * 60 * 1000,
): Promise<T> {
  const [payloadB64, sigB64] = (state || "").split(".");
  if (!payloadB64 || !sigB64) throw new Error("Invalid state format");

  const key = await importKey(["verify"]);
  const sigBinary = Uint8Array.from(fromBase64Url(sigB64), (c) => c.charCodeAt(0));
  const ok = await crypto.subtle.verify("HMAC", key, sigBinary, encoder.encode(payloadB64));
  if (!ok) throw new Error("Invalid state signature");

  const parsed = JSON.parse(fromBase64Url(payloadB64));
  if (typeof parsed?.iat === "number" && Date.now() - parsed.iat > maxAgeMs) {
    throw new Error("State expired");
  }
  return parsed as T;
}
