import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export const useConnectedInbox = () => {
  const { user } = useAuth();
  const [hasConnectedInbox, setHasConnectedInbox] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setHasConnectedInbox(false);
      setLoading(false);
      return;
    }

    const check = async () => {
      const { data } = await supabase
        .from("connected_email_accounts")
        .select("id")
        .eq("is_active", true)
        .limit(1);
      setHasConnectedInbox(!!(data && data.length > 0));
      setLoading(false);
    };

    check();
  }, [user]);

  return { hasConnectedInbox, loading };
};
