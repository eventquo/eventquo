import { describe, it, expect } from "vitest";
import { decideAbcSwap } from "../../supabase/functions/_shared/abcDiscount";

describe("ABC intro offer moves to 30% off for life", () => {
  it("remembers a subscription that redeemed the intro by promo code", () => {
    expect(decideAbcSwap({ couponIds: ["ABC_WEBINAR_65_4MO"], metadata: {} })).toBe("tag");
  });
  it("leaves a running intro alone once remembered", () => {
    expect(decideAbcSwap({ couponIds: ["ABC_WEBINAR_65_4MO"], metadata: { campaign: "abc_webinar" } })).toBe("none");
  });
  it("applies the lifetime discount when the intro has ended", () => {
    expect(decideAbcSwap({ couponIds: [], metadata: { campaign: "abc_webinar" } })).toBe("apply_lifetime");
  });
  it("does not discount subscriptions that never had the ABC offer", () => {
    expect(decideAbcSwap({ couponIds: [], metadata: {} })).toBe("none");
  });
  it("does not apply the lifetime discount twice", () => {
    expect(decideAbcSwap({ couponIds: ["ABC_MEMBER_30_FOREVER"], metadata: { campaign: "abc_webinar" } })).toBe("mark_done");
    expect(decideAbcSwap({ couponIds: [], metadata: { campaign: "abc_webinar", post_intro_applied: "true" } })).toBe("none");
  });
});
