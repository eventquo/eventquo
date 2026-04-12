import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface QuoBalance {
  monthly_quos: number;
  top_up_quos: number;
}

export const useQuos = () => {
  const { user } = useAuth();
  const [balance, setBalance] = useState<QuoBalance>({ monthly_quos: 50, top_up_quos: 0 });
  const [loading, setLoading] = useState(true);

  const fetchBalance = useCallback(async () => {
    if (!user) return;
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
  }, [user]);

  useEffect(() => { fetchBalance(); }, [fetchBalance]);

  const deductQuos = useCallback(async (action: string, cost: number): Promise<boolean> => {
    try {
      const { data, error } = await supabase.functions.invoke("deduct-quos", {
        body: { action, cost },
      });
      if (error) {
        // Parse the response body for insufficient_quos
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
  }, []);

  const totalQuos = balance.monthly_quos + balance.top_up_quos;

  return {
    balance,
    totalQuos,
    loading,
    deductQuos,
    refreshBalance: fetchBalance,
  };
};
