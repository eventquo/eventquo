import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Plus, Trash2, GripVertical, Mail, Phone, MessageSquare, CheckSquare, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Flow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger_entity: string;
  trigger_event: string;
  conditions: any;
  contact_count: number;
}

interface FlowStep {
  id: string;
  flow_id: string;
  sort_order: number;
  name: string;
  action_type: string;
  delay_days: number;
  delay_time: string;
  status: string;
  subject: string | null;
  body: string | null;
  is_batch: boolean;
}

const ACTION_ICONS = {
  email: Mail,
  sms: MessageSquare,
  phone: Phone,
  todo: CheckSquare,
};

const ACTION_LABELS = {
  email: "Email",
  sms: "SMS",
  phone: "Phone Call",
  todo: "To Do",
};

const AdminFlowDetail = () => {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const [flow, setFlow] = useState<Flow | null>(null);
  const [steps, setSteps] = useState<FlowStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    if (!flowId) return;
    const [{ data: flowData }, { data: stepsData }] = await Promise.all([
      (supabase.from("flows") as any).select("*").eq("id", flowId).single(),
      (supabase.from("flow_steps") as any).select("*").eq("flow_id", flowId).order("sort_order"),
    ]);
    if (flowData) setFlow(flowData as Flow);
    if (stepsData) setSteps(stepsData as FlowStep[]);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [flowId]);

  const handleSaveFlow = async () => {
    if (!flow) return;
    setSaving(true);
    const { error } = await (supabase.from("flows") as any).update({
      name: flow.name,
      description: flow.description,
      status: flow.status,
      trigger_entity: flow.trigger_entity,
      trigger_event: flow.trigger_event,
      conditions: flow.conditions,
    }).eq("id", flow.id);
    if (error) { toast.error("Failed to save"); setSaving(false); return; }
    toast.success("Flow saved");
    setSaving(false);
  };

  const handleAddStep = async () => {
    if (!flowId) return;
    const newSortOrder = steps.length > 0 ? Math.max(...steps.map(s => s.sort_order)) + 1 : 0;
    const { data, error } = await (supabase.from("flow_steps") as any).insert({
      flow_id: flowId,
      sort_order: newSortOrder,
      name: "Untitled Step",
      action_type: "email",
      delay_days: 1,
      delay_time: "09:00:00",
      status: "live",
      is_batch: true,
    }).select().single();
    if (error) { toast.error("Failed to add step"); return; }
    setSteps([...steps, data as FlowStep]);
  };

  const handleDeleteStep = async (stepId: string) => {
    const { error } = await (supabase.from("flow_steps") as any).delete().eq("id", stepId);
    if (error) { toast.error("Failed to delete step"); return; }
    setSteps(steps.filter(s => s.id !== stepId));
  };

  const handleUpdateStep = async (stepId: string, updates: Partial<FlowStep>) => {
    const { error } = await (supabase.from("flow_steps") as any).update(updates).eq("id", stepId);
    if (error) { toast.error("Failed to update step"); return; }
    setSteps(steps.map(s => s.id === stepId ? { ...s, ...updates } : s));
  };

  if (loading) return <p className="text-muted-foreground text-sm p-8">Loading…</p>;
  if (!flow) return null;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/flows")} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
      </div>

      {/* Flow Details */}
      <Card className="mb-6">
        <CardHeader className="border-b border-border">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Flow Settings</h2>
            <div className="flex items-center gap-3">
              <Label htmlFor="flow-status" className="text-sm">Live</Label>
              <Switch
                id="flow-status"
                checked={flow.status === "live"}
                onCheckedChange={(checked) => setFlow({ ...flow, status: checked ? "live" : "draft" })}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-4">
          <div>
            <Label htmlFor="flow-name">Flow Name</Label>
            <Input
              id="flow-name"
              value={flow.name}
              onChange={(e) => setFlow({ ...flow, name: e.target.value })}
              placeholder="e.g., New Lead Follow-up"
            />
          </div>
          <div>
            <Label htmlFor="flow-desc">Description</Label>
            <Textarea
              id="flow-desc"
              value={flow.description || ""}
              onChange={(e) => setFlow({ ...flow, description: e.target.value })}
              placeholder="What does this flow do?"
              rows={2}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="trigger-entity">Trigger: Entity Type</Label>
              <Select
                value={flow.trigger_entity}
                onValueChange={(v) => setFlow({ ...flow, trigger_entity: v })}
              >
                <SelectTrigger id="trigger-entity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="contact">Contacts</SelectItem>
                  <SelectItem value="vendor">Vendors</SelectItem>
                  <SelectItem value="event">Events</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="trigger-event">Trigger: Event</Label>
              <Select
                value={flow.trigger_event}
                onValueChange={(v) => setFlow({ ...flow, trigger_event: v })}
              >
                <SelectTrigger id="trigger-event">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="created">Created</SelectItem>
                  <SelectItem value="tag_added">Tag Added</SelectItem>
                  <SelectItem value="event_date">Event Date</SelectItem>
                  <SelectItem value="type_changed">Type Changed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={handleSaveFlow} disabled={saving}>
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Save Flow Settings
          </Button>
        </CardContent>
      </Card>

      {/* Steps */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Flow Steps</h2>
          <Button onClick={handleAddStep} variant="outline" size="sm" className="gap-2">
            <Plus className="w-4 h-4" /> Add Step
          </Button>
        </div>

        {steps.length === 0 ? (
          <div className="bg-background border border-border rounded-sm p-12 text-center">
            <p className="text-muted-foreground text-sm mb-4">No steps yet. Add your first step to get started.</p>
            <Button onClick={handleAddStep} variant="outline" className="gap-2">
              <Plus className="w-4 h-4" /> Add Step
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {steps.map((step, index) => {
              const ActionIcon = ACTION_ICONS[step.action_type as keyof typeof ACTION_ICONS];
              return (
                <Card key={step.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex items-center gap-2 shrink-0">
                        <GripVertical className="w-4 h-4 text-muted-foreground cursor-move" />
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
                          {index + 1}
                        </div>
                      </div>
                      <div className="flex-1 space-y-3">
                        <div className="grid grid-cols-3 gap-3">
                          <Input
                            value={step.name}
                            onChange={(e) => handleUpdateStep(step.id, { name: e.target.value })}
                            placeholder="Step name"
                          />
                          <Select
                            value={step.action_type}
                            onValueChange={(v) => handleUpdateStep(step.id, { action_type: v })}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(ACTION_LABELS).map(([value, label]) => (
                                <SelectItem key={value} value={value}>
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="flex items-center gap-2">
                            <Input
                              type="number"
                              value={step.delay_days}
                              onChange={(e) => handleUpdateStep(step.id, { delay_days: parseInt(e.target.value) || 0 })}
                              placeholder="0"
                              className="w-20"
                            />
                            <span className="text-sm text-muted-foreground">days</span>
                            <Input
                              type="time"
                              value={step.delay_time}
                              onChange={(e) => handleUpdateStep(step.id, { delay_time: e.target.value })}
                              className="w-28"
                            />
                          </div>
                        </div>
                        {(step.action_type === "email" || step.action_type === "sms") && (
                          <>
                            <Input
                              value={step.subject || ""}
                              onChange={(e) => handleUpdateStep(step.id, { subject: e.target.value })}
                              placeholder="Subject line..."
                            />
                            <Textarea
                              value={step.body || ""}
                              onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                              placeholder="Message body... Use {{first_name}}, {{last_name}}, {{email}}, etc."
                              rows={4}
                            />
                          </>
                        )}
                        {(step.action_type === "phone" || step.action_type === "todo") && (
                          <Textarea
                            value={step.body || ""}
                            onChange={(e) => handleUpdateStep(step.id, { body: e.target.value })}
                            placeholder="Instructions or notes..."
                            rows={3}
                          />
                        )}
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleDeleteStep(step.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminFlowDetail;
