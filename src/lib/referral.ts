/**
 * Referral tracking utilities.
 * Captures ?ref= parameter from the URL and stores it as a cookie.
 */

const COOKIE_NAME = "eq_ref";
const DEFAULT_COOKIE_DAYS = 30;

/** Read the referral code from the cookie */
export function getReferralCode(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Set the referral cookie */
function setReferralCookie(code: string, days: number) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(code)}; expires=${expires}; path=/; SameSite=Lax`;
}

/** Check URL for ?ref= param, set cookie, and optionally log the click */
export async function captureReferral() {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get("ref");
  if (!ref) return;

  // Don't overwrite existing cookie
  if (getReferralCode()) return;

  setReferralCookie(ref, DEFAULT_COOKIE_DAYS);

  // Log the click via edge function
  try {
    const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
    if (!projectId) return;
    await fetch(`https://${projectId}.supabase.co/functions/v1/track-referral`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        referral_code: ref,
        user_agent: navigator.userAgent,
      }),
    });
  } catch {
    // Silent fail — tracking shouldn't block the user
  }

  // Clean the URL
  params.delete("ref");
  const newSearch = params.toString();
  const newUrl = window.location.pathname + (newSearch ? `?${newSearch}` : "") + window.location.hash;
  window.history.replaceState(null, "", newUrl);
}
