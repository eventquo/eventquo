import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Loader2, Zap, Trash2, ToggleLeft, ToggleRight, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { motion } from "framer-motion";

interface Automation {
  id: string;
  name: string;
  trigger_type: string;
  trigger_config: any;
  template_body: string;
  from_number: string | null;
  is_active: boolean;
  created_at: string;
}

const TRIGGER_TYPES = [
  { value: "event_created", label: "Event Created" },
  { value: "lead_status_changed", label: "Lead Status Changed" },
  { value: "tag_added", label: "Tag Added" },
  { value: "payment_received", label: "Payment Received" },
  { value: "form_submitted", label: "Form Submitted" },
];

const MERGE_TAGS = [
  { tag: "{{contact_name}}", desc: "Contact full name" },
  { tag: "{{contact_first_name}}", desc: "First name" },
  { tag: "{{contact_email}}", desc: "Email address" },
  { tag: "{{event_date}}", desc: "Event date" },
  { tag: "{{event_name}}", desc: "Event name" },
  { tag: "{{company_name}}", desc: "Your company name" },
];

const MarketingAutomations = () => {
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<Automation | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("");
  const [templateBody, setTemplateBody] = useState("");
  const [fromNumber, setFromNumber] = useState("");

  const fetchAutomations = async () => {
    try {
      const { data, error } = await (supabase.from("sms_automations" as any) as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setAutomations(data || []);
    } catch (e) {
      console.error("Failed to fetch automations:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAutomations();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setTriggerType("");
    setTemplateBody("");
    setFromNumber("");
    setShowDialog(true);
  };

  const openEdit = (auto: Automation) => {
    setEditing(auto);
    setName(auto.name);
    setTriggerType(auto.trigger_type);
    setTemplateBody(auto.template_body);
    setFromNumber(auto.from_number || "");
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !triggerType || !templateBody.trim()) {
      toast.error("Please fill in all required fields");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const { error } = await (supabase.from("sms_automations" as any) as any)
          .update({
            name: name.trim(),
            trigger_type: triggerType,
            template_body: templateBody.trim(),
            from_number: fromNumber.trim() || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editing.id);
        if (error) throw error;
        toast.success("Automation updated");
      } else {
        const { error } = await (supabase.from("sms_automations" as any) as any)
          .insert({
            name: name.trim(),
            trigger_type: triggerType,
            template_body: templateBody.trim(),
            from_number: fromNumber.trim() || null,
          });
        if (error) throw error;
        toast.success("Automation created");
      }
      setShowDialog(false);
      fetchAutomations();
    } catch (e: any) {
      toast.error(e.message || "Failed to save automation");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (auto: Automation) => {
    try {
      const { error } = await (supabase.from("sms_automations" as any) as any)
        .update({ is_active: !auto.is_active, updated_at: new Date().toISOString() })
        .eq("id", auto.id);
      if (error) throw error;
      toast.success(auto.is_active ? "Automation paused" : "Automation activated");
      fetchAutomations();
    } catch (e: any) {
      toast.error(e.message || "Failed to update automation");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await (supabase.from("sms_automations" as any) as any).delete().eq("id", id);
      if (error) throw error;
      toast.success("Automation deleted");
      fetchAutomations();
    } catch (e: any) {
      toast.error(e.message || "Failed to delete automation");
    }
  };

  const insertMergeTag = (tag: string) => {
    setTemplateBody((prev) => prev + tag);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Marketing Automations</h2>
          <p className="text-sm text-muted-foreground">Trigger automated SMS messages based on events and actions.</p>
        </div>
        <Button onClick={openCreate} size="sm">
          <Plus className="w-4 h-4 mr-1.5" /> New Automation
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading automations…
        </div>
      ) : automations.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Zap className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No automations yet. Create your first automated SMS flow.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {automations.map((auto, i) => (
            <motion.div
              key={auto.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="bg-background border border-border rounded-lg p-4 flex items-start gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-sm font-medium text-foreground">{auto.name}</h3>
                  <span className={`text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                    auto.is_active ? "bg-green-500/10 text-green-600" : "bg-muted text-muted-foreground"
                  }`}>
                    {auto.is_active ? "Active" : "Paused"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Trigger: {TRIGGER_TYPES.find((t) => t.value === auto.trigger_type)?.label || auto.trigger_type}
                </p>
                <p className="text-xs text-muted-foreground mt-1 truncate max-w-md">
                  {auto.template_body}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Switch checked={auto.is_active} onCheckedChange={() => handleToggle(auto)} />
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(auto)}>
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(auto.id)}>
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Automation" : "New Automation"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-sm font-medium">Automation Name</Label>
              <Input
                placeholder="e.g. Welcome SMS"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Trigger</Label>
              <Select value={triggerType} onValueChange={setTriggerType}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select a trigger…" />
                </SelectTrigger>
                <SelectContent>
                  {TRIGGER_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm font-medium">From Number (optional override)</Label>
              <Input
                placeholder="Uses default Twilio number if empty"
                value={fromNumber}
                onChange={(e) => setFromNumber(e.target.value)}
                className="mt-1 font-mono text-sm"
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Message Template</Label>
              </div>
              <Textarea
                placeholder="Hi {{contact_first_name}}, thanks for booking with us!"
                value={templateBody}
                onChange={(e) => setTemplateBody(e.target.value)}
                rows={5}
                className="mt-1 text-sm"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {MERGE_TAGS.map((m) => (
                  <button
                    key={m.tag}
                    type="button"
                    onClick={() => insertMergeTag(m.tag)}
                    className="text-[10px] px-2 py-1 rounded bg-accent/10 text-accent hover:bg-accent/20 transition-colors font-mono"
                    title={m.desc}
                  >
                    {m.tag}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 text-right">{templateBody.length}/1600</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {editing ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MarketingAutomations;
