import { render, waitFor, act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";

const mocks = vi.hoisted(() => ({
  identify: vi.fn(), reset: vi.fn(), properties: vi.fn(),
  listener: undefined as ((event: string, session: Session | null) => void) | undefined,
}));
vi.mock("@heycatch/sdk", () => ({ analytics: {
  setIdentity: mocks.identify, resetIdentity: mocks.reset,
  setPersonProperties: mocks.properties,
} }));
vi.mock("@/hooks/useOrgId", () => ({ clearOrgIdCache: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: {
    onAuthStateChange: vi.fn((listener) => {
      mocks.listener = listener;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
    getSession: vi.fn(async () => ({ data: { session: null } })),
  },
  from: vi.fn(() => ({ select: () => ({ eq: async () => ({ data: [] }) }) })),
} }));

import { AuthProvider } from "./useAuth";

describe("HeyCatch auth identity", () => {
  beforeEach(() => vi.clearAllMocks());

  it("identifies a signed-in user once and resets identity on sign-out", async () => {
    const view = render(<AuthProvider><div /></AuthProvider>);
    await act(async () => {});
    const session: Session = {
      access_token: "", refresh_token: "", expires_in: 3600, token_type: "bearer",
      user: {
      id: "test-user-id", email: "test@example.invalid",
      app_metadata: {}, aud: "authenticated",
      user_metadata: { full_name: "Test User" }, created_at: "2026-11-07T00:00:00Z",
    } };
    act(() => mocks.listener?.("SIGNED_IN", session));
    await waitFor(() => expect(mocks.identify).toHaveBeenCalledTimes(1));
    expect(mocks.identify).toHaveBeenCalledWith("test-user-id",
      { email: "test@example.invalid", name: "Test User" },
      { signup_date: "2026-11-07T00:00:00Z" });
    act(() => mocks.listener?.("TOKEN_REFRESHED", session));
    expect(mocks.identify).toHaveBeenCalledTimes(1);
    act(() => mocks.listener?.("SIGNED_OUT", null));
    expect(mocks.reset).toHaveBeenCalledTimes(1);
    view.unmount();
  });
});