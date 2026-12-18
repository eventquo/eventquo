import { describe, expect, it } from "vitest";
import { getRecentReminderEmailsNewestFirst, shouldSendSetupReminder } from "../../supabase/functions/_shared/setup-reminder";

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

describe("setup reminder delivery history", () => {
  it("blocks a recipient whose latest reminder is pending or sent", () => {
    const recent = getRecentReminderEmailsNewestFirst([
      { recipient_email: "pending@example.com", status: "pending" },
      { recipient_email: "sent@example.com", status: "sent" },
      { recipient_email: "sent@example.com", status: "pending" },
    ]);

    expect(recent.has("pending@example.com")).toBe(true);
    expect(recent.has("sent@example.com")).toBe(true);
  });

  it("allows a retry when the latest reminder attempt failed", () => {
    const recent = getRecentReminderEmailsNewestFirst([
      { recipient_email: "planner@example.com", status: "failed" },
      { recipient_email: "planner@example.com", status: "pending" },
    ]);

    expect(recent.has("planner@example.com")).toBe(false);
  });
});
