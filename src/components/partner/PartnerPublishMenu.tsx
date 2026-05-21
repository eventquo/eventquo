import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface PartnerOpt { id: string; name: string; badge_label: string; badge_color: string; }

interface Props {
  /** Table to update — must have partner_id (uuid) and visible_to_all (bool) columns */
  table: "event_task_templates" | "agreement_templates" | "message_templates" | "itinerary_templates";
  rowId: string;
  partnerId: string | null | undefined;
  visibleToAll?: boolean;
  onChanged?: () => void;
}

/**
 * Super-admin-only control. Lets a super admin tag any template with a partner_id
 * and toggle the `visible_to_all` flag, so the template appears as an
 * "ABC Approved" template inside connected (or all) orgs' template settings.
 */
const PartnerPublishMenu = ({ table, rowId, partnerId, visibleToAll, onChanged }: Props) => {
  const { role } = useAuth();
  const [open, setOpen] = useState(false);
  const [partners, setPartners] = useState<PartnerOpt[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pid, setPid] = useState<string>(partnerId || "none");
  const [vta, setVta] = useState<boolean>(!!visibleToAll);

  useEffect(() => { setPid(partnerId || "none"); setVta(!!visibleToAll); }, [partnerId, visibleToAll]);

  useEffect(() => {
    if (!open || partners.length) return;
    (async () => {
      setLoading(true);
      const { data } = await supabase
        .from("partners" as any)
        .select("id,name,badge_label,badge_color")
        .eq("is_active", true)
        .order("name");
      setPartners(((data as unknown) as PartnerOpt[]) || []);
      setLoading(false);
    })();
  }, [open, partners.length]);

  if (role !== "super_admin") return null;

  const save = async () => {
    setSaving(true);
    const newPartnerId = pid === "none" ? null : pid;
    const { error } = await (supabase
      .from(table as any) as any)
      .update({ partner_id: newPartnerId, visible_to_all: newPartnerId ? vta : false })
      .eq("id", rowId);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Partner publishing updated");
    setOpen(false);
    onChanged?.();
  };

  const current = partners.find((p) => p.id === partnerId);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1.5 text-[11px] text-purple-600 hover:text-purple-700"
          title="Publish as partner template (super admin)"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {partnerId ? (current?.badge_label || "Partner") : "Publish as Partner"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3" align="end">
        <div className="space-y-1.5">
          <Label className="text-xs">Partner</Label>
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Loading partners…</div>
          ) : (
            <Select value={pid} onValueChange={setPid}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— Not a partner template —</SelectItem>
                {partners.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name} ({p.badge_label})</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <p className="text-[10px] text-muted-foreground">Linked orgs of the selected partner will see this template with the partner badge.</p>
        </div>
        <div className="flex items-center justify-between rounded-md border px-2.5 py-2">
          <div>
            <Label className="text-xs">Visible to all orgs</Label>
            <p className="text-[10px] text-muted-foreground">Show even to orgs not linked to this partner.</p>
          </div>
          <Switch checked={vta} disabled={pid === "none"} onCheckedChange={setVta} />
        </div>
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Save"}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default PartnerPublishMenu;
