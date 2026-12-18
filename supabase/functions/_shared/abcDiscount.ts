// ABC members who take the 65%-off intro offer move to 30% off for life once
// the intro ends, however they redeemed it (landing page or a promo code).
export const ABC_INTRO_COUPON = "ABC_WEBINAR_65_4MO";
export const ABC_LIFETIME_COUPON = "ABC_MEMBER_30_FOREVER";
export const ABC_CAMPAIGN = "abc_webinar";

export type AbcSwapAction = "tag" | "apply_lifetime" | "mark_done" | "none";

export function decideAbcSwap(input: {
  couponIds: string[];
  metadata: Record<string, string> | null | undefined;
}): AbcSwapAction {
  const meta = input.metadata ?? {};
  const tagged = meta.campaign === ABC_CAMPAIGN;
  const done = meta.post_intro_applied === "true";

  // Intro still running: make sure the subscription is remembered as ABC.
  if (input.couponIds.includes(ABC_INTRO_COUPON)) return tagged ? "none" : "tag";
  if (!tagged || done) return "none";
  // Any discount already in place (lifetime or otherwise) is left as is.
  if (input.couponIds.length > 0) return "mark_done";
  return "apply_lifetime";
}
