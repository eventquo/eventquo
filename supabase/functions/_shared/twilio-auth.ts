import { createClient } from "npm:@supabase/supabase-js@2.95.3";

export class TwilioAuthError extends Error {
  readonly status = 401;
  constructor() {
    super("Your sign-in has expired. Please sign in again, then try again.");
  }
}

// Verify signing-key JWTs without depending on a separate Auth user lookup.
export async function requireTwilioUser(req: Request): Promise<string> {
  const header = req.headers.get("Authorization");
  const match = header?.match(/^Bearer\s+(\S+)$/i);
  if (!match) throw new TwilioAuthError();
  const client = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.auth.getClaims(match[1]);
  if (error || !data?.claims?.sub || data.claims.role !== "authenticated") {
    throw new TwilioAuthError();
  }
  return data.claims.sub;
}