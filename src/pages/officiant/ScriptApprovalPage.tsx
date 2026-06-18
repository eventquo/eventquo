import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { sanitizeHtml } from "@/lib/sanitizeHtml";

interface ApprovalRow {
  id: string;
  trip_id: string;
  script_snapshot_html: string | null;
  approved_at: string | null;
  declined_at: string | null;
  approved_by_name: string | null;
}

export default function ScriptApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const [row, setRow] = useState<ApprovalRow | null>(null);
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showDecline, setShowDecline] = useState(false);
  const [done, setDone] = useState<"approved" | "declined" | null>(null);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data } = await (supabase.rpc as any)("get_script_approval_by_token", { _token: token });
      const r = Array.isArray(data) ? data[0] : data;
      setRow(r || null);
      if (r?.approved_at) setDone("approved");
      else if (r?.declined_at) setDone("declined");
    })();
  }, [token]);

  const submit = async (decision: "approved" | "declined") => {
    if (!token) return;
    if (decision === "approved" && !name.trim()) { toast.error("Please enter your name"); return; }
    setSubmitting(true);
    const { error } = await (supabase.rpc as any)("submit_script_decision", {
      _token: token, _decision: decision, _name: name || null, _reason: reason || null,
    });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    setDone(decision);
  };

  if (!row) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;

  if (done) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#fdfaf3] px-6 text-center">
        {done === "approved" ? <CheckCircle2 className="w-12 h-12 text-green-500 mb-3" /> : <XCircle className="w-12 h-12 text-red-500 mb-3" />}
        <h1 className="text-2xl font-serif">
          {done === "approved" ? "Script approved — thank you!" : "Feedback received"}
        </h1>
        <p className="text-sm text-muted-foreground mt-2">Your officiant has been notified.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdfaf3] py-10 px-6">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-3xl font-serif mb-1">Review your ceremony script</h1>
        <p className="text-sm text-muted-foreground mb-6">Read carefully. Once approved, this version is locked.</p>

        <div
          className="rounded-lg bg-white border p-8 font-serif text-base leading-relaxed whitespace-pre-wrap mb-6"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(row.script_snapshot_html || "") }}
        />

        {!showDecline ? (
          <div className="space-y-3">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your full name" />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowDecline(true)}>Request changes</Button>
              <Button onClick={() => submit("approved")} disabled={submitting}>
                {submitting ? "Submitting…" : "Approve script"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What would you like changed?" className="min-h-[120px]" />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => setShowDecline(false)}>Back</Button>
              <Button variant="destructive" onClick={() => submit("declined")} disabled={submitting || !reason.trim()}>
                Send feedback
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
