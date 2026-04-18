import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { PhoneOff, Phone, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface MyPhone {
  number: string;
  label?: string;
  extension?: string;
  ring_enabled?: boolean;
}

const DndToggleCard = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasPhone, setHasPhone] = useState(false);
  const [phone, setPhone] = useState<MyPhone | null>(null);
  const [forwardEnabled, setForwardEnabled] = useState(false);

  const load = async () => {
    try {
      const { data, error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "get_my_phone" },
      });
      if (error) throw error;
      setHasPhone(!!data?.has_phone);
      setPhone(data?.phone || null);
      setForwardEnabled(!!data?.forward_enabled);
    } catch (e) {
      // silently ignore — user may not be in a Twilio-enabled org
      setHasPhone(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleToggle = async (next: boolean) => {
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke("manage-twilio-connection", {
        body: { action: "toggle_my_ring", ring_enabled: next },
      });
      if (error) throw error;
      setPhone((p) => (p ? { ...p, ring_enabled: next } : p));
      toast.success(next ? "Ringing enabled" : "Do Not Disturb on");
    } catch (e: any) {
      toast.error("Could not update");
    }
    setSaving(false);
  };

  if (loading || !hasPhone) return null;

  const ringOn = phone?.ring_enabled !== false;

  return (
    <div className="bg-background border border-border rounded-lg p-4 flex items-center gap-4">
      <div
        className={`w-10 h-10 rounded-full flex items-center justify-center ${
          ringOn ? "bg-[hsl(var(--icon-sage)/0.15)]" : "bg-muted"
        }`}
      >
        {ringOn ? (
          <Phone className="w-4 h-4 text-[hsl(var(--icon-sage))]" />
        ) : (
          <PhoneOff className="w-4 h-4 text-muted-foreground" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">
          {ringOn ? "Receiving calls" : "Do Not Disturb"}
        </p>
        <p className="text-[11px] text-muted-foreground truncate">
          {phone?.label || phone?.number}
          {phone?.extension ? ` · ext ${phone.extension}` : ""}
          {!forwardEnabled ? " · forwarding disabled by admin" : ""}
        </p>
      </div>
      {saving ? (
        <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
      ) : (
        <Switch checked={ringOn} onCheckedChange={handleToggle} disabled={!forwardEnabled} />
      )}
    </div>
  );
};

export default DndToggleCard;
