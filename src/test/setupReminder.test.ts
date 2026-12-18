import { describe, expect, it } from "vitest";
import { shouldSendSetupReminder } from "../../supabase/functions/_shared/setup-reminder";

const eligibleUser = {
  email: "planner@example.com",
  emailConfirmedAt: "2026-12-01T00:00:00Z",
  hasRole: false,
  hasOrganization: false,
  profileStatus: "active",
  hasRecentReminder: false,
};

describe("setup reminder eligibility", () => {
  it("includes a confirmed active signup with no role or organization", () => {
    expect(shouldSendSetupReminder(eligibleUser)).toBe(true);
  });

  it("excludes an unconfirmed email", () => {
    expect(shouldSendSetupReminder({ ...eligibleUser, emailConfirmedAt: null })).toBe(false);
  });

  it("excludes anyone who already has a role", () => {
    expect(shouldSendSetupReminder({ ...eligibleUser, hasRole: true })).toBe(false);
  });

  it("excludes anyone who already owns an organization", () => {
    expect(shouldSendSetupReminder({ ...eligibleUser, hasOrganization: true })).toBe(false);
  });

  it("excludes inactive or suspended accounts", () => {
    expect(shouldSendSetupReminder({ ...eligibleUser, profileStatus: "inactive" })).toBe(false);
    expect(shouldSendSetupReminder({ ...eligibleUser, profileStatus: "suspended" })).toBe(false);
  });

  it("does not send a duplicate within the reminder cooldown", () => {
    expect(shouldSendSetupReminder({ ...eligibleUser, hasRecentReminder: true })).toBe(false);
  });
});
