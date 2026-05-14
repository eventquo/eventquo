import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export type VisibilityScope =
  | { kind: "trip"; tripId: string; orgId: string }
  | { kind: "client"; clientId: string; orgId: string };

export function useFileVisibility(
  scope: VisibilityScope | null,
  provider: "google_drive" | "dropbox" | null
) {
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const refetch = useCallback(async () => {
    if (!scope || !provider) return;
    setLoading(true);
    try {
      let q = (supabase as any)
        .from("file_visibility")
        .select("provider_file_id, is_client_visible")
        .eq("org_id", scope.orgId)
        .eq("provider", provider)
        .eq("is_client_visible", true);
      if (scope.kind === "trip") q = q.eq("trip_id", scope.tripId);
      else q = q.eq("client_id", scope.clientId);
      const { data } = await q;
      setVisibleIds(new Set((data || []).map((r: any) => r.provider_file_id)));
    } finally {
      setLoading(false);
    }
  }, [scope?.kind, (scope as any)?.tripId, (scope as any)?.clientId, scope?.orgId, provider]);

  useEffect(() => { void refetch(); }, [refetch]);

  const toggle = useCallback(async (
    providerFileId: string,
    next: boolean,
    meta?: { name?: string; mimeType?: string }
  ) => {
    if (!scope || !provider) return;
    const row: any = {
      org_id: scope.orgId,
      provider,
      provider_file_id: providerFileId,
      is_client_visible: next,
      file_name: meta?.name ?? null,
      mime_type: meta?.mimeType ?? null,
    };
    if (scope.kind === "trip") row.trip_id = scope.tripId;
    else row.client_id = scope.clientId;

    // Manual upsert (partial unique indexes can't be used as ON CONFLICT targets via PostgREST)
    let existingQuery = (supabase as any)
      .from("file_visibility")
      .select("id")
      .eq("org_id", scope.orgId)
      .eq("provider", provider)
      .eq("provider_file_id", providerFileId);
    if (scope.kind === "trip") existingQuery = existingQuery.eq("trip_id", scope.tripId);
    else existingQuery = existingQuery.eq("client_id", scope.clientId);
    const { data: existing, error: selErr } = await existingQuery.maybeSingle();
    if (selErr) throw selErr;

    if (existing?.id) {
      const { error } = await (supabase as any)
        .from("file_visibility")
        .update({
          is_client_visible: next,
          file_name: row.file_name,
          mime_type: row.mime_type,
        })
        .eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await (supabase as any)
        .from("file_visibility")
        .insert(row);
      if (error) throw error;
    }
    setVisibleIds(prev => {
      const s = new Set(prev);
      if (next) s.add(providerFileId); else s.delete(providerFileId);
      return s;
    });
  }, [scope?.kind, (scope as any)?.tripId, (scope as any)?.clientId, scope?.orgId, provider]);

  return { visibleIds, loading, toggle, refetch };
}
