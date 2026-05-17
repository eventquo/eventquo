import { supabase } from "@/integrations/supabase/client";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

/**
 * Fetch a Twilio media URL through the authenticated proxy and return a
 * short-lived blob URL safe to use in <img src> / <audio src>.
 * Caller should URL.revokeObjectURL() when done if you cache them.
 */
export async function fetchTwilioMediaBlobUrl(twilioUrl: string): Promise<string | null> {
  try {
    const u = new URL(twilioUrl);
    if (!u.hostname.endsWith("twilio.com")) return twilioUrl;
  } catch {
    return null;
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) return null;

  const proxyUrl = `${SUPABASE_URL}/functions/v1/twilio-media-proxy?url=${encodeURIComponent(twilioUrl)}`;
  const res = await fetch(proxyUrl, {
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (!res.ok) return null;
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
