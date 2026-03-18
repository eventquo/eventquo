import { createContext, useContext, useEffect, useState, useRef, ReactNode, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { clearOrgIdCache } from "@/hooks/useOrgId";
import type { User, Session } from "@supabase/supabase-js";

type UserRole = "super_admin" | "admin" | "client" | "vendor" | "staff" | null;

export const PLAN_TIERS = {
  package_one: {
    price_id: "price_1T5Vf9LsAwzWAa1F597IaIAx",
    yearly_price_id: "price_1T6cxiLsAwzWAa1Fedi7UWKP",
    product_id: "prod_U3cupfSyvDqli7",
    yearly_product_id: "prod_U4mW9KuNx3wz5F",
    name: "Starter",
    price: 15.95,
    yearly_price: 159.50,
    contacts: 50,
    events: 5,
    users: 1,
    features: {
      todos: true,
      flows: false,
      staff: false,
      forms: false,
      payments: false,
      messages: false,
      branding: false,
    },
  },
  package_two: {
    price_id: "price_1T5VfLLsAwzWAa1FjsGFsxCq",
    yearly_price_id: "price_1T6cyPLsAwzWAa1Fkpxpkew0",
    product_id: "prod_U3cvtoUeTbiuGc",
    yearly_product_id: "prod_U4mXjmXkBZANoB",
    name: "Professional",
    price: 34.95,
    yearly_price: 349.50,
    contacts: 500,
    events: 25,
    users: 2,
    features: {
      todos: true,
      flows: true,
      staff: false,
      forms: true,
      payments: true,
      messages: true,
      branding: false,
    },
  },
  package_three: {
    price_id: "price_1T5VhXLsAwzWAa1Fqybzv401",
    yearly_price_id: "price_1T6cyeLsAwzWAa1FxQcIXjtQ",
    product_id: "prod_U3cxpmqZQKycRf",
    yearly_product_id: "prod_U4mXSdBSLjEmXh",
    name: "Business",
    price: 49.95,
    yearly_price: 499.50,
    contacts: 5000,
    events: 100,
    users: 5,
    features: {
      todos: true,
      flows: true,
      staff: true,
      forms: true,
      payments: true,
      messages: true,
      branding: true,
    },
  },
} as const;

export const OVERAGE_RATES = {
  contact: 0.10,
  event: 0.10,
  user: 10.00,
} as const;

export type PlanTier = keyof typeof PLAN_TIERS | null;

export interface SubscriptionInfo {
  subscribed: boolean;
  onTrial: boolean;
  trialEnd: string | null;
  productId: string | null;
  subscriptionEnd: string | null;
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
  productId: null,
  subscriptionEnd: null,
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
    if (val.product_id === productId || val.yearly_product_id === productId) return key as PlanTier;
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
    // Prioritize super_admin > admin > client
    const roles = data.map((r) => r.role as UserRole);
    if (roles.includes("super_admin")) setRole("super_admin");
    else if (roles.includes("admin")) setRole("admin");
    else if (roles.includes("vendor")) setRole("vendor" as UserRole);
    else if (roles.includes("staff")) setRole("staff" as UserRole);
    else setRole(roles[0]);
  };

  const checkSubscription = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("check-subscription");
      if (error) throw error;
      setSubscription({
        subscribed: data.subscribed ?? false,
        onTrial: data.on_trial ?? false,
        trialEnd: data.trial_end ?? null,
        productId: data.product_id ?? null,
        subscriptionEnd: data.subscription_end ?? null,
        tier: getTierFromProductId(data.product_id ?? null),
        loading: false,
      });
    } catch (e) {
      console.error("check-subscription error:", e);
      setSubscription((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  // Track whether initial load is complete to avoid flashing loading state on token refresh
  const initialLoadDone = useRef(false);

  useEffect(() => {
    // Detect if URL hash contains auth tokens (magic link callback)
    const hashHasAuthTokens = window.location.hash.includes("access_token") || window.location.hash.includes("type=");

    const { data: { subscription: authSub } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          // Only show loading on the very first auth resolution, not on TOKEN_REFRESHED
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
        setSession(session);
        setUser(session?.user ?? null);
        if (session?.user) {
          fetchRole(session.user.id).then(() => {
            initialLoadDone.current = true;
            setLoading(false);
          });
        } else if (!hashHasAuthTokens) {
          // Only set loading false if there are no auth tokens pending in the URL
          initialLoadDone.current = true;
          setLoading(false);
        }
        // If hash has auth tokens, onAuthStateChange will handle setting loading=false
      })
      .catch((err) => {
        console.error("getSession failed:", err);
        initialLoadDone.current = true;
        setLoading(false);
      });

    // Safety timeout: never allow auth loading to hang indefinitely in PWA/mobile refreshes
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
    }, hashHasAuthTokens ? 5000 : 8000);

    return () => {
      authSub.unsubscribe();
      if (safetyTimer) clearTimeout(safetyTimer);
    };
  }, []);

  // Check subscription when role is admin
  useEffect(() => {
    if (role === "admin" || role === "super_admin") {
      checkSubscription();
    }
  }, [role, checkSubscription]);

  const signOut = async () => {
    clearOrgIdCache();
    await supabase.auth.signOut();
    // Force navigation to login page (especially important for PWA)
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
