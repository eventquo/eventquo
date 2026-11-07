import { createContext, useContext, useEffect, useState, useRef, ReactNode, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { clearOrgIdCache } from "@/hooks/useOrgId";
import type { User, Session } from "@supabase/supabase-js";
import { analytics } from "@heycatch/sdk";

type UserRole = "super_admin" | "admin" | "referrer" | "client" | "vendor" | "staff" | null;

/** Detect if the user is likely in Canada based on timezone */
export function detectUserCountry(): "CA" | "OTHER" {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const canadianTimezones = [
      "America/Toronto", "America/Vancouver", "America/Montreal",
      "America/Edmonton", "America/Winnipeg", "America/Halifax",
      "America/St_Johns", "America/Regina", "America/Yellowknife",
      "America/Iqaluit", "America/Whitehorse", "America/Moncton",
      "America/Goose_Bay", "America/Glace_Bay", "America/Rankin_Inlet",
      "America/Resolute", "America/Thunder_Bay", "America/Nipigon",
      "America/Rainy_River", "America/Atikokan", "America/Cambridge_Bay",
      "America/Inuvik", "America/Creston", "America/Dawson_Creek",
      "America/Fort_Nelson", "America/Dawson", "America/Swift_Current",
    ];
    if (tz && canadianTimezones.includes(tz)) return "CA";
  } catch {}
  return "OTHER";
}

export function getUserCurrencySymbol(): string {
  return detectUserCountry() === "CA" ? "CA$" : "$";
}

export const PLAN_TIERS = {
  package_one: {
    price_id: "price_1TDWjyLsAwzWAa1F6hn6iU8Z",
    yearly_price_id: "price_1TDWkRLsAwzWAa1FZnehGYZP",
    cad_price_id: "price_1TEsgaLsAwzWAa1FAuxBkumb",
    cad_yearly_price_id: "price_1TEshCLsAwzWAa1F1r0sqmM5",
    product_id: "prod_UBuZVRtymguRAV",
    yearly_product_id: "prod_UBuZCSzGryP6ID",
    cad_product_id: "prod_UDJJrd8e3rDEjj",
    cad_yearly_product_id: "prod_UDJJilHfqnz6Qz",
    name: "Starter",
    price: 29,
    yearly_price: 290,
    contacts: Infinity,
    events: Infinity,
    users: 1,
    max_active_projects: 3,
    features: {
      todos: true,
      flows: false,
      staff: false,
      forms: true,
      payments: true,
      messages: false,
      branding: false,
      seating: false,
      vendor_portals: false,
      analytics: false,
    },
  },
  package_two: {
    price_id: "price_1TDWkrLsAwzWAa1FPhz9Tjr6",
    yearly_price_id: "price_1TDWlFLsAwzWAa1FsFokQRR5",
    cad_price_id: "price_1TEshhLsAwzWAa1FKW77qtYT",
    cad_yearly_price_id: "price_1TEsi9LsAwzWAa1FjlzqTxpW",
    product_id: "prod_UBuaPE1P3LrnPG",
    yearly_product_id: "prod_UBuahEa5470Lg4",
    cad_product_id: "prod_UDJKgwhyVzAlcd",
    cad_yearly_product_id: "prod_UDJKX5WIrlpyM5",
    name: "Professional",
    price: 49,
    yearly_price: 490,
    contacts: Infinity,
    events: Infinity,
    users: 3,
    max_active_projects: Infinity,
    features: {
      todos: true,
      flows: false,
      staff: false,
      forms: true,
      payments: true,
      messages: true,
      branding: false,
      seating: true,
      vendor_portals: true,
      analytics: false,
    },
  },
  package_three: {
    price_id: "price_1TrLYeLsAwzWAa1FymWMUxm7",
    yearly_price_id: "price_1TrLa1LsAwzWAa1FYbJj9y1J",
    cad_price_id: "price_1TrLaxLsAwzWAa1FVIbz7Cnw",
    cad_yearly_price_id: "price_1TrLbGLsAwzWAa1FQvxPlbEj",
    product_id: "prod_Ur3g2LyOiS7D3q",
    yearly_product_id: "prod_Ur3hLdCTR3V6W9",
    cad_product_id: "prod_Ur3itpzVqoW1ul",
    cad_yearly_product_id: "prod_Ur3iw7pbjGZ7om",
    name: "Business",
    price: 135,
    yearly_price: 1350,
    contacts: Infinity,
    events: Infinity,
    users: 10,
    max_active_projects: Infinity,
    features: {
      todos: true,
      flows: true,
      staff: true,
      forms: true,
      payments: true,
      messages: true,
      branding: true,
      seating: true,
      vendor_portals: true,
      analytics: true,
    },
  },
} as const;

export type PlanTier = keyof typeof PLAN_TIERS | null;

export interface SubscriptionInfo {
  subscribed: boolean;
  onTrial: boolean;
  trialEnd: string | null;
  billingStartsAt: string | null;
  productId: string | null;
  subscriptionEnd: string | null;
  cancelAtPeriodEnd: boolean;
  tier: PlanTier;
  loading: boolean;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  role: UserRole;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
  subscription: SubscriptionInfo;
  refreshSubscription: () => Promise<void>;
}

const defaultSubscription: SubscriptionInfo = {
  subscribed: false,
  onTrial: false,
  trialEnd: null,
  billingStartsAt: null,
  productId: null,
  subscriptionEnd: null,
  cancelAtPeriodEnd: false,
  tier: null,
  loading: true,
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  role: null,
  loading: true,
  signOut: async () => {},
  refreshRole: async () => {},
  subscription: defaultSubscription,
  refreshSubscription: async () => {},
});

function getTierFromProductId(productId: string | null): PlanTier {
  if (!productId) return null;
  for (const [key, val] of Object.entries(PLAN_TIERS)) {
    if (val.product_id === productId || val.yearly_product_id === productId || val.cad_product_id === productId || val.cad_yearly_product_id === productId) return key as PlanTier;
  }
  return null;
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<SubscriptionInfo>(defaultSubscription);

  const fetchRole = async (userId: string) => {
    const { data } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (!data || data.length === 0) {
      setRole(null);
      return;
    }
    const roles = data.map((r) => r.role as UserRole);
    if (roles.includes("super_admin")) setRole("super_admin");
    else if (roles.includes("admin")) setRole("admin");
    else if (roles.includes("referrer")) setRole("referrer");
    else if (roles.includes("vendor")) setRole("vendor" as UserRole);
    else if (roles.includes("staff")) setRole("staff" as UserRole);
    else setRole(roles[0]);
  };

  const checkSubscription = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("check-subscription");
      if (error) throw error;
      const tier = getTierFromProductId(data.product_id ?? null);
      analytics.setPersonProperties({
        plan: tier ?? (data.on_trial ? "trial" : data.status ?? "unsubscribed"),
      });
      setSubscription({
        subscribed: data.subscribed ?? false,
        onTrial: data.on_trial ?? false,
        trialEnd: data.trial_end ?? null,
        billingStartsAt: data.billing_starts_at ?? null,
        productId: data.product_id ?? null,
        subscriptionEnd: data.subscription_end ?? null,
        cancelAtPeriodEnd: data.cancel_at_period_end ?? false,
        tier: getTierFromProductId(data.product_id ?? null),
        loading: false,
      });
    } catch (e) {
      console.error("check-subscription error:", e);
      setSubscription((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  const initialLoadDone = useRef(false);
  const analyticsUserId = useRef<string | null>(null);

  const syncAnalyticsIdentity = (authUser: User | null) => {
    if (!authUser) {
      if (analyticsUserId.current) analytics.resetIdentity();
      analyticsUserId.current = null;
      return;
    }
    if (analyticsUserId.current === authUser.id) return;
    analytics.setIdentity(authUser.id, {
      email: authUser.email,
      name: authUser.user_metadata?.full_name ?? authUser.user_metadata?.name,
    }, { signup_date: authUser.created_at });
    analyticsUserId.current = authUser.id;
  };

  useEffect(() => {
    const hashHasAuthTokens = window.location.hash.includes("access_token") || window.location.hash.includes("type=");

    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        syncAnalyticsIdentity(session?.user ?? null);
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          if (!initialLoadDone.current) {
            setLoading(true);
          }
          setTimeout(() => {
            fetchRole(session.user.id).then(() => {
              initialLoadDone.current = true;
              setLoading(false);
            });
          }, 0);
        } else {
          setRole(null);
          setSubscription(defaultSubscription);
          initialLoadDone.current = true;
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        syncAnalyticsIdentity(session?.user ?? null);
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          fetchRole(session.user.id).then(() => {
            initialLoadDone.current = true;
            setLoading(false);
          });
        } else if (!hashHasAuthTokens) {
          initialLoadDone.current = true;
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("getSession failed:", err);
        initialLoadDone.current = true;
        setLoading(false);
      });

    let safetyTimer: ReturnType<typeof setTimeout> | undefined;
    safetyTimer = setTimeout(() => {
      setLoading((prev) => {
        if (prev) {
          console.warn("Auth resolution timed out; continuing without blocking UI");
          initialLoadDone.current = true;
          return false;
        }
        return prev;
      });
    }, hashHasAuthTokens ? 5000 : 6000);

    return () => {
      authSub.unsubscribe();
      if (safetyTimer) clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    if (role === "admin" || role === "super_admin") {
      checkSubscription();
    }
  }, [role, checkSubscription]);

  const signOut = async () => {
    clearOrgIdCache();
    try { sessionStorage.removeItem("org_picked"); } catch {}
    try {
      const { clearCrmListState } = await import("@/hooks/useCrmListState");
      clearCrmListState();
    } catch {}
    // Clear active org so the picker shows again next sign-in for multi-org users
    try {
      if (user) {
        await supabase.rpc("set_active_org_id", { _org_id: null as unknown as string });
      }
    } catch {}
    await supabase.auth.signOut();
    window.location.href = "/auth";
  };

  const refreshRole = async () => {
    if (user) await fetchRole(user.id);
  };

  return (
    <AuthContext.Provider value={{ user, session, role, loading, signOut, refreshRole, subscription, refreshSubscription: checkSubscription }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
