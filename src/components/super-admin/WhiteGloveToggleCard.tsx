import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";

const WhiteGloveToggleCard = ({ orgId }: { orgId: string }) => {
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: org }, { data: reqs }] = await Promise.all([
        supabase.from("organizations").select("white_glove_enabled").eq("id", orgId).maybeSingle(),
        supabase.from("white_glove_requests").select("status").eq("org_id", orgId).order("created_at", { ascending: false }).limit(1),
      ]);
      setOn(!!org?.white_glove_enabled);
      setStatus(reqs?.[0]?.status || null);
    })();
  }, [orgId]);

  const toggle = async (v: boolean) => {
    setOn(v);
    const { error } = await supabase.from("organizations").update({ white_glove_enabled: v }).eq("id", orgId);
    if (error) { setOn(!v); toast.error("Couldn't update"); } else toast.success(v ? "White Glove banner turned on" : "White Glove banner turned off");
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4" /> Free White Glove Onboarding</h3>
          <p className="text-xs text-muted-foreground mt-1">Shows this subscriber a banner inviting them to upload their old CRM data.</p>
        </div>
        <Switch checked={on} onCheckedChange={toggle} />
      </div>
      {status && (
        <p className="text-sm">Submission: <strong className="capitalize">{status.replace("_", " ")}</strong> · <Link className="underline" to="/super-admin/white-glove">Open queue</Link></p>
      )}
    </div>
  );
};

export default WhiteGloveToggleCard;
