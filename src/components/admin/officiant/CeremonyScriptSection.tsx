import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Presentation, Save, FileText } from "lucide-react";
import { toast } from "sonner";

export default function CeremonyScriptSection({ tripId }: { tripId: string }) {
  const { orgId } = useOrgId();
  const [scriptId, setScriptId] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("ceremony_scripts" as any) as any)
        .select("id, content_html").eq("trip_id", tripId).maybeSingle();
      if (data) { setScriptId((data as any).id); setContent((data as any).content_html || ""); }
      setLoading(false);
    })();
  }, [tripId]);

  const save = async () => {
    if (!orgId) return;
    setSaving(true);
    if (scriptId) {
      await (supabase.from("ceremony_scripts" as any) as any).update({
        content_html: content, content_text: content,
      }).eq("id", scriptId);
    } else {
      const { data } = await (supabase.from("ceremony_scripts" as any) as any).insert({
        org_id: orgId, trip_id: tripId, content_html: content, content_text: content,
      }).select("id").single();
      if (data) setScriptId((data as any).id);
    }
    setSaving(false);
    toast.success("Script saved");
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-serif font-semibold flex items-center gap-2"><FileText className="w-4 h-4 text-violet-500" /> Ceremony Script</h3>
          <p className="text-xs text-muted-foreground">Draft the full ceremony. Use Presentation Mode at the altar.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to={`/officiant/script/${tripId}`} target="_blank">
              <Presentation className="w-4 h-4 mr-1.5" /> Presentation Mode
            </Link>
          </Button>
          <Button size="sm" onClick={save} disabled={saving}>
            <Save className="w-4 h-4 mr-1.5" /> {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>

      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Welcome friends and family… "
        className="min-h-[500px] font-serif text-base leading-relaxed"
      />
    </div>
  );
}
