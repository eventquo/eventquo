import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";

export interface OrgInfo {
  id: string;
  name: string;
  logo_url: string | null;
  monogram_url: string | null;
}

interface ClientPortalContextValue {
  /** The single "primary" client ID (first one found) */
  clientId: string | null;
  /** All client IDs for this user (handles multi-record cases) */
  clientIds: string[];
  /** Whether we're in admin preview mode */
  isPreview: boolean;
  /** Still resolving the client */
  loading: boolean;
  /** Map of org_id → org info (name, logo) */
  orgMap: Record<string, OrgInfo>;
  /** Map of org_id → client IDs in that org */
  clientsByOrg: Record<string, string[]>;
  /** Ordered list of org IDs the client belongs to */
  orgIds: string[];
}

const ClientPortalContext = createContext<ClientPortalContextValue>({
  clientId: null,
  clientIds: [],
  isPreview: false,
  loading: true,
  orgMap: {},
  clientsByOrg: {},
  orgIds: [],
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
  const [orgMap, setOrgMap] = useState<Record<string, OrgInfo>>({});
  const [clientsByOrg, setClientsByOrg] = useState<Record<string, string[]>>({});
  const [orgIds, setOrgIds] = useState<string[]>([]);

  useEffect(() => {
    if (!user) { setLoading(false); return; }

    const resolve = async () => {
      let resolvedClientIds: string[] = [];

      if (isPreview && previewClientId) {
        // Admin previewing a specific client
        setClientId(previewClientId);
        resolvedClientIds = [previewClientId];

        // Also fetch any other client records with the same user_id within the SAME org
        const { data: clientRec } = await supabase
          .from("clients")
          .select("user_id, org_id")
          .eq("id", previewClientId)
          .maybeSingle();

        if (clientRec?.user_id && clientRec?.org_id) {
          const { data: allRecs } = await supabase
            .from("clients")
            .select("id, org_id")
            .eq("user_id", clientRec.user_id);
          if (allRecs && allRecs.length > 0) {
            resolvedClientIds = allRecs.map(c => c.id);
          }
        }
      } else {
        // Real client — look up by auth user id
        const { data: recs } = await supabase
          .from("clients")
          .select("id, org_id")
          .eq("user_id", user.id);
        resolvedClientIds = (recs || []).map(c => c.id);
        setClientId(resolvedClientIds[0] || null);
      }

      setClientIds(resolvedClientIds);

      // Build client → org mapping and fetch org details
      if (resolvedClientIds.length > 0) {
        const { data: clientRecs } = await supabase
          .from("clients")
          .select("id, org_id")
          .in("id", resolvedClientIds);

        const byOrg: Record<string, string[]> = {};
        const orgIdSet = new Set<string>();
        (clientRecs || []).forEach(c => {
          if (!c.org_id) return;
          orgIdSet.add(c.org_id);
          if (!byOrg[c.org_id]) byOrg[c.org_id] = [];
          byOrg[c.org_id].push(c.id);
        });

        const uniqueOrgIds = Array.from(orgIdSet);
        if (uniqueOrgIds.length > 0) {
          const { data: orgs } = await supabase
            .from("organizations")
            .select("id, name, logo_url, monogram_url")
            .in("id", uniqueOrgIds);

          const map: Record<string, OrgInfo> = {};
          (orgs || []).forEach(o => {
            map[o.id] = { id: o.id, name: o.name, logo_url: o.logo_url, monogram_url: o.monogram_url };
          });
          setOrgMap(map);
        }

        setClientsByOrg(byOrg);
        setOrgIds(uniqueOrgIds);
      }

      setLoading(false);
    };
    resolve();
  }, [user, isPreview, previewClientId]);

  return (
    <ClientPortalContext.Provider value={{ clientId, clientIds, isPreview, loading, orgMap, clientsByOrg, orgIds }}>
      {children}
    </ClientPortalContext.Provider>
  );
};
