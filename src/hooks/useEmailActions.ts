import { useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type EmailActionKind =
  | "mark_read"
  | "mark_unread"
  | "star"
  | "unstar"
  | "move"
  | "add_folder"
  | "trash"
  | "untrash"
  | "delete";

/**
 * Sends a state change through the action-dispatcher so the same change
 * appears in Gmail/Outlook immediately. Optimistic locally; the webhook
 * reconciles authoritative state shortly after.
 */
export const useEmailActions = () => {
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (emailIds: string[], action: EmailActionKind, payload?: Record<string, unknown>) => {
      if (emailIds.length === 0) return;
      setPending(true);
      try {
        const { data, error } = await supabase.functions.invoke("email-action-dispatcher", {
          body: { email_ids: emailIds, action, payload },
        });
        if (error) throw error;
        const results = (data?.results || []) as Array<{ status: string; error?: string }>;
        const failed = results.filter((r) => r.status !== "ok").length;
        if (failed > 0) {
          toast.error(`${failed} of ${results.length} action(s) could not sync with your provider.`);
        }
        return data;
      } catch (e: any) {
        toast.error(`Action failed: ${e?.message || "Unknown error"}`);
        throw e;
      } finally {
        setPending(false);
      }
    },
    [],
  );

  return { run, pending };
};
