import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";

interface QuoBalance {
  monthly_quos: number;
  top_up_quos: number;
}

const UNLIMITED_ORG_IDS = ["59a972be-c98e-43c2-bcb7-9f18d10e6bcc"];
const UNLIMITED_VALUE = 999999;

export const useQuos = () => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [balance, setBalance] = useState<QuoBalance>({ monthly_quos: 50, top_up_quos: 0 });
  const [loading, setLoading] = useState(true);

  const isUnlimited = !!orgId && UNLIMITED_ORG_IDS.includes(orgId);

  const fetchBalance = useCallback(async () => {
    if (!user) return;
    if (isUnlimited) {
      setBalance({ monthly_quos: UNLIMITED_VALUE, top_up_quos: UNLIMITED_VALUE });
      setLoading(false);
      return;
    }
    try {
      const { data } = await supabase
        .from("quo_balances")
        .select("monthly_quos, top_up_quos")
        .limit(1)
        .maybeSingle();
      if (data) {
        setBalance({ monthly_quos: (data as any).monthly_quos ?? 50, top_up_quos: (data as any).top_up_quos ?? 0 });
      }
    } catch (e) {
      console.error("Failed to fetch quo balance:", e);
    } finally {
      setLoading(false);
    }
  }, [user, isUnlimited]);

  useEffect(() => { fetchBalance(); }, [fetchBalance]);

  const deductQuos = useCallback(async (action: string, cost: number): Promise<boolean> => {
    // Unlimited orgs bypass the edge function entirely
    if (isUnlimited) {
      setBalance({ monthly_quos: UNLIMITED_VALUE, top_up_quos: UNLIMITED_VALUE });
      return true;
    }
    try {
      const { data, error } = await supabase.functions.invoke("deduct-quos", {
        body: { action, cost },
      });
      if (error) {
        if (error.message?.includes("402") || (data as any)?.error === "insufficient_quos") {
          return false;
        }
        throw error;
      }
      if (data?.success) {
        setBalance({ monthly_quos: data.monthly_quos, top_up_quos: data.top_up_quos });
        return true;
      }
      if (data?.error === "insufficient_quos") {
        setBalance({ monthly_quos: data.monthly_quos, top_up_quos: data.top_up_quos });
        return false;
      }
      return false;
    } catch (e: any) {
      console.error("Deduct quos failed:", e);
      toast.error("Failed to process AI credits");
      return false;
    }
  }, [isUnlimited]);

  const totalQuos = isUnlimited ? UNLIMITED_VALUE : balance.monthly_quos + balance.top_up_quos;

  return {
    balance,
    totalQuos,
    isUnlimited,
    loading,
    deductQuos,
    refreshBalance: fetchBalance,
  };
};
