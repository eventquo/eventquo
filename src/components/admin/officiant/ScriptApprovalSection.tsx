import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Copy, Send, XCircle } from "lucide-react";
import { toast } from "sonner";

interface Approval {
  id: string;
  approval_token: string;
  sent_at: string | null;
  approved_at: string | null;
  approved_by_name: string | null;
  declined_at: string | null;
  decline_reason: string | null;
}

export default function ScriptApprovalSection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [approvals, setApprovals] = useState<Approval[]>([]);

  const fetchData = async () => {
    const { data } = await (supabase.from("script_approvals" as any) as any)
      .select("id, approval_token, sent_at, approved_at, approved_by_name, declined_at, decline_reason")
      .eq("trip_id", tripId).order("created_at", { ascending: false });
    setApprovals((data || []) as Approval[]);
  };
  useEffect(() => { fetchData(); }, [tripId]);

  const sendForApproval = async () => {
    if (!orgId) return;
    const { data: script } = await (supabase.from("ceremony_scripts" as any) as any)
      .select("content_html").eq("trip_id", tripId).maybeSingle();
    if (!script || !(script as any).content_html) {
      toast.error("Write the ceremony script first.");
      return;
    }
    await (supabase.from("script_approvals" as any) as any).insert({
      org_id: orgId, trip_id: tripId,
      script_snapshot_html: (script as any).content_html,
      sent_at: new Date().toISOString(),
    });
    toast.success("Approval request created. Copy the link to send.");
    fetchData();
  };

  const copyLink = (token: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/script-approval/${token}`);
    toast.success("Link copied");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-violet-500" /> Script Sign-Off</h3>
          <p className="text-xs text-muted-foreground">Lock the script and have the couple approve before the day.</p>
        </div>
        <Button size="sm" onClick={sendForApproval}><Send className="w-4 h-4 mr-1.5" /> Request approval</Button>
      </div>

      <div className="space-y-2">
        {approvals.map(a => (
          <div key={a.id} className="rounded-lg border bg-card p-3 flex items-center justify-between gap-2">
            <div className="text-sm">
              <p className="font-medium">
                {a.approved_at ? `Approved by ${a.approved_by_name || "client"}` : a.declined_at ? "Declined" : "Awaiting decision"}
              </p>
              <p className="text-xs text-muted-foreground">
                Sent {a.sent_at ? new Date(a.sent_at).toLocaleString() : "—"}
                {a.decline_reason && ` · Reason: ${a.decline_reason}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {a.approved_at && <Badge className="bg-green-100 text-green-800">Approved</Badge>}
              {a.declined_at && <Badge variant="destructive">Declined</Badge>}
              {!a.approved_at && !a.declined_at && (
                <Button size="sm" variant="outline" onClick={() => copyLink(a.approval_token)}>
                  <Copy className="w-3.5 h-3.5 mr-1" /> Copy link
                </Button>
              )}
            </div>
          </div>
        ))}
        {approvals.length === 0 && <p className="text-xs text-muted-foreground">No approval requests yet.</p>}
      </div>
    </div>
  );
}
