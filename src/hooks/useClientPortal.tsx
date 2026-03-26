import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

interface ClientPortalContextValue {
  /** The single "primary" client ID (first one found) */
  clientId: string | null;
  /** All client IDs for this user (handles multi-record cases) */
  clientIds: string[];
  /** Whether we're in admin preview mode */
  isPreview: boolean;
  /** Still resolving the client */
  loading: boolean;
}

const ClientPortalContext = createContext<ClientPortalContextValue>({
  clientId: null,
  clientIds: [],
  isPreview: false,
  loading: true,
});

export const useClientPortal = () => useContext(ClientPortalContext);

export const ClientPortalProvider = ({ children }: { children: ReactNode }) => {
  const { user, role } = useAuth();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "true" && (role === "admin" || role === "super_admin");
  const previewClientId = searchParams.get("clientId");

  const [clientId, setClientId] = useState<string | null>(null);
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }

    const resolve = async () => {
      if (isPreview && previewClientId) {
        // Admin previewing a specific client — use that client's records
        setClientId(previewClientId);
        setClientIds([previewClientId]);

        // Also fetch any other client records with the same user_id as this client
        const { data: clientRec } = await supabase
          .from("clients")
          .select("user_id")
          .eq("id", previewClientId)
          .maybeSingle();

        if (clientRec?.user_id) {
          const { data: allRecs } = await supabase
            .from("clients")
            .select("id")
            .eq("user_id", clientRec.user_id);
          if (allRecs && allRecs.length > 0) {
            setClientIds(allRecs.map(c => c.id));
          }
        }
      } else {
        // Real client — look up by auth user id
        const { data: recs } = await supabase
          .from("clients")
          .select("id")
          .eq("user_id", user.id);
        const ids = (recs || []).map(c => c.id);
        setClientIds(ids);
        setClientId(ids[0] || null);
      }
      setLoading(false);
    };
    resolve();
  }, [user, isPreview, previewClientId]);

  return (
    <ClientPortalContext.Provider value={{ clientId, clientIds, isPreview, loading }}>
      {children}
    </ClientPortalContext.Provider>
  );
};
