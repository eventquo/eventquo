import { supabase } from "@/integrations/supabase/client";
import type { Session } from "@supabase/supabase-js";

let refreshing: Promise<Session | null> | null = null;
const signInError = () => new Error("Your sign-in has expired. Please sign in again, then try again.");

async function refreshSession() {
  if (!refreshing) {
    refreshing = supabase.auth.refreshSession()
      .then(({ data, error }) => error ? null : data.session)
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

/** Explicitly send the current user JWT; retry only rejected authentication, never provider failures. */
export async function invokeTwilio(
  name: "twilio-voice-token" | "manage-twilio-connection",
  options: { body?: object } = {},
) {
  const { data: { session: current } } = await supabase.auth.getSession();
  let session = current;
  if (!session) return { data: null, error: signInError() };
  let refreshed = false;
  if (session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 60) {
    session = await refreshSession();
    refreshed = true;
  }
  if (!session) return { data: null, error: signInError() };
  const invoke = (s: Session) => supabase.functions.invoke(name, {
    ...options, headers: { Authorization: `Bearer ${s.access_token}` },
  });
  let result = await invoke(session);
  if (result.error?.context?.status === 401 && !refreshed) {
    session = await refreshSession();
    if (!session) return { data: null, error: signInError() };
    result = await invoke(session);
  }
  if (result.error) {
    try {
      const details = await result.error.context?.clone().json();
      if (details?.error) return { data: null, error: new Error(details.error) };
    } catch { /* Keep the original transport error if there is no JSON response. */ }
  }
  return result;
}