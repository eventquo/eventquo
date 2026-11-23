import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn(), invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: mocks.getSession, refreshSession: mocks.refreshSession },
  functions: { invoke: mocks.invoke },
} }));
import { invokeTwilio } from "./invokeTwilio";

const session = { access_token: "fake-test-session", expires_at: 9999999999 };
const unauthorized = () => ({ data: null, error: { context: new Response(
  JSON.stringify({ error: "Sign in again" }), { status: 401 },
) } });

describe("Twilio session recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session } });
    mocks.refreshSession.mockResolvedValue({ data: { session }, error: null });
    mocks.invoke.mockResolvedValue({ data: { connected: true }, error: null });
  });

  it("does not call a protected function while signed out", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    const result = await invokeTwilio("twilio-voice-token");
    expect(result.error).toBeInstanceOf(Error);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("sends the current user session explicitly", async () => {
    await invokeTwilio("manage-twilio-connection", { body: { action: "check" } });
    expect(mocks.invoke).toHaveBeenCalledWith("manage-twilio-connection", {
      body: { action: "check" }, headers: { Authorization: "Bearer fake-test-session" },
    });
  });

  it("refreshes an expiring session before making a request", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { ...session, expires_at: 1 } } });
    await invokeTwilio("twilio-voice-token");
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });

  it("retries an authentication rejection once with the refreshed session", async () => {
    mocks.invoke.mockResolvedValueOnce(unauthorized());
    const result = await invokeTwilio("manage-twilio-connection", { body: { action: "save" } });
    expect(result.data.connected).toBe(true);
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });

  it("stops after one retry when authentication is still rejected", async () => {
    mocks.invoke.mockImplementation(async () => unauthorized());
    const result = await invokeTwilio("twilio-voice-token");
    expect(result.error?.message).toBe("Sign in again");
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
  });

  it("never replays a write for a Twilio provider failure", async () => {
    mocks.invoke.mockResolvedValue({ data: null, error: { context: new Response(
      JSON.stringify({ error: "Invalid phone number" }), { status: 400 },
    ) } });
    const result = await invokeTwilio("manage-twilio-connection", { body: { action: "save" } });
    expect(result.error?.message).toBe("Invalid phone number");
    expect(mocks.refreshSession).not.toHaveBeenCalled();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });

  it("stops if the session cannot be refreshed", async () => {
    mocks.invoke.mockResolvedValueOnce(unauthorized());
    mocks.refreshSession.mockResolvedValue({ data: { session: null }, error: new Error("Expired") });
    const result = await invokeTwilio("twilio-voice-token");
    expect(result.error).toBeInstanceOf(Error);
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
  });
});