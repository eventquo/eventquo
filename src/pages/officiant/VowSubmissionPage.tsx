import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Lock, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function VowSubmissionPage() {
  const { token } = useParams<{ token: string }>();
  const [meta, setMeta] = useState<{ partner_label: string; has_submission: boolean } | null>(null);
  const [vow, setVow] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data } = await (supabase.rpc as any)("get_vow_submission_meta", { _token: token });
      const row = Array.isArray(data) ? data[0] : data;
      setMeta(row || null);
    })();
  }, [token]);

  const submit = async () => {
    if (!vow.trim() || !token) return;
    setSubmitting(true);
    const { error } = await (supabase.rpc as any)("submit_vow", { _token: token, _vow_text: vow });
    setSubmitting(false);
    if (error) { toast.error(error.message); return; }
    setDone(true);
  };

  if (!meta) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;

  if (done || meta.has_submission) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#fdfaf3] px-6 text-center">
        <CheckCircle2 className="w-12 h-12 text-violet-500 mb-3" />
        <h1 className="text-2xl font-serif">Your vows are safely in the vault.</h1>
        <p className="text-sm text-muted-foreground mt-2">Your officiant has them. Your partner cannot see them.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdfaf3] py-12 px-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-4 text-violet-600">
          <Lock className="w-5 h-5" />
          <span className="text-xs uppercase tracking-widest font-semibold">Private Vow Vault</span>
        </div>
        <h1 className="text-3xl font-serif mb-2">{meta.partner_label}, write your vows</h1>
        <p className="text-sm text-muted-foreground mb-6">Take your time. Only your officiant will see this — never your partner.</p>
        <Textarea
          value={vow}
          onChange={(e) => setVow(e.target.value)}
          placeholder="From the moment we met…"
          className="min-h-[400px] font-serif text-base leading-relaxed"
        />
        <div className="mt-4 flex justify-end">
          <Button onClick={submit} disabled={submitting || !vow.trim()}>
            {submitting ? "Submitting…" : "Submit my vows"}
          </Button>
        </div>
      </div>
    </div>
  );
}
