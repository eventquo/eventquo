import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tag, Layers, CalendarIcon, Users, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FLOW_TRIGGERS,
  TRIGGER_CATEGORIES,
  getTriggerDef,
  type TriggerDef,
  type DynamicParamType,
} from "@/lib/flow-triggers";

interface TriggerPickerProps {
  triggerValue: string;
  conditions: Record<string, any>;
  onTriggerChange: (value: string) => void;
  onConditionChange: (conditions: Record<string, any>) => void;
  // Data sources for dynamic pickers
  tags: { id: string; name: string; color: string; group_id?: string | null }[];
  tagGroups: { id: string; name: string; color: string }[];
  leadTypes: { value: string; label: string }[];
  pipelineStages: { id: string; name: string; color: string; client_type_key: string }[];
  staffMembers: { id: string; name: string }[];
  forms: { id: string; name: string }[];
  customDateFields: { id: string; field_name: string; entity_type: string }[];
}

const EVENT_STATUSES = [
  { value: "cancelled", label: "Cancelled" },
  { value: "postponed", label: "Postponed" },
  { value: "completed", label: "Completed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "tentative", label: "Tentative" },
];

const RSVP_STATUSES = [
  { value: "any", label: "Any RSVP" },
  { value: "attending", label: "Attending" },
  { value: "not_attending", label: "Not Attending" },
];

const PAYMENT_TYPES = [
  { value: "any", label: "Any Payment" },
  { value: "full", label: "Full Payment" },
  { value: "partial", label: "Partial / Deposit" },
];

const TODO_DUE_OPTIONS = [
  { value: "overdue", label: "Overdue" },
  { value: "due_today", label: "Due Today" },
  { value: "due_in_x", label: "Due in X Days" },
];

const FlowTriggerPicker = ({
  triggerValue,
  conditions,
  onTriggerChange,
  onConditionChange,
  tags,
  tagGroups,
  leadTypes,
  pipelineStages,
  staffMembers,
  forms,
  customDateFields,
}: TriggerPickerProps) => {
  const triggerDef = getTriggerDef(triggerValue);

  const setCondition = (key: string, value: any) => {
    onConditionChange({ ...conditions, [key]: value });
  };

  const triggerTagType = conditions.trigger_tag_type || "tag";

  const renderDynamicParam = (param: DynamicParamType) => {
    switch (param) {
      case "tag":
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={triggerTagType} onValueChange={(v) => onConditionChange({ ...conditions, trigger_tag_type: v, trigger_tag_id: "" })}>
              <SelectTrigger className="h-8 w-auto text-sm border-dashed gap-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="tag">Specific Tag</SelectItem>
                <SelectItem value="tag_group">Tag Group</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-muted-foreground text-xs">→</span>
            {triggerTagType === "tag_group" ? (
              <Select value={conditions.trigger_tag_id || ""} onValueChange={(v) => setCondition("trigger_tag_id", v)}>
                <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_tag_id ? "border-solid" : "border-dashed border-destructive/60")}>
                  <Layers className="w-3 h-3" />
                  <SelectValue placeholder="Select group…" />
                </SelectTrigger>
                <SelectContent>
                  {tagGroups.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ background: g.color }} />
                        {g.name}
                        <span className="text-[10px] text-muted-foreground ml-1">
                          ({tags.filter((t) => t.group_id === g.id).length} tags)
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Select value={conditions.trigger_tag_id || ""} onValueChange={(v) => setCondition("trigger_tag_id", v)}>
                <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_tag_id ? "border-solid" : "border-dashed border-destructive/60")}>
                  <Tag className="w-3 h-3" />
                  <SelectValue placeholder="Select tag…" />
                </SelectTrigger>
                <SelectContent>
                  {tags.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ background: t.color || "#6b7280" }} />
                        {t.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        );

      case "lead_type":
        return (
          <Select value={conditions.trigger_lead_type || ""} onValueChange={(v) => setCondition("trigger_lead_type", v)}>
            <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_lead_type ? "border-solid" : "border-dashed border-destructive/60")}>
              <SelectValue placeholder="Select lead type…" />
            </SelectTrigger>
            <SelectContent>
              {leadTypes.map((lt) => (
                <SelectItem key={lt.value} value={lt.value}>{lt.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "pipeline_stage": {
        // Group stages by client_type_key (lead type)
        const grouped: Record<string, typeof pipelineStages> = {};
        pipelineStages.forEach((s) => {
          const key = s.client_type_key || "other";
          if (!grouped[key]) grouped[key] = [];
          grouped[key].push(s);
        });
        const groupLabels: Record<string, string> = {};
        leadTypes.forEach((lt) => { groupLabels[lt.value] = lt.label; });
        return (
          <Select value={conditions.trigger_pipeline_stage_id || ""} onValueChange={(v) => setCondition("trigger_pipeline_stage_id", v)}>
            <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_pipeline_stage_id ? "border-solid" : "border-dashed border-destructive/60")}>
              <SelectValue placeholder="Select stage…" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(grouped).map(([key, stages]) => (
                <div key={key}>
                  <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {groupLabels[key] || key}
                  </div>
                  {stages.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                        {s.name}
                      </div>
                    </SelectItem>
                  ))}
                </div>
              ))}
            </SelectContent>
          </Select>
        );
      }

      case "staff_member":
        return (
          <Select value={conditions.trigger_staff_id || ""} onValueChange={(v) => setCondition("trigger_staff_id", v)}>
            <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_staff_id ? "border-solid" : "border-dashed border-destructive/60")}>
              <Users className="w-3 h-3" />
              <SelectValue placeholder="Select member…" />
            </SelectTrigger>
            <SelectContent>
              {staffMembers.map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "date_field": {
        const contactDateFields = [
          { value: "created_at", label: "Created Date" },
        ];
        const entityCustomDateFields = customDateFields.filter((cf) => cf.entity_type === "client" || cf.entity_type === "contact");
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={conditions.trigger_date_field || ""} onValueChange={(v) => setCondition("trigger_date_field", v)}>
              <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_date_field ? "border-solid" : "border-dashed border-destructive/60")}>
                <CalendarIcon className="w-3 h-3" />
                <SelectValue placeholder="Select date field…" />
              </SelectTrigger>
              <SelectContent>
                {contactDateFields.map((sf) => (
                  <SelectItem key={sf.value} value={sf.value}>{sf.label}</SelectItem>
                ))}
                {entityCustomDateFields.length > 0 && (
                  <>
                    <div className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Custom Fields</div>
                    {entityCustomDateFields.map((cf) => (
                      <SelectItem key={`custom:${cf.id}`} value={`custom:${cf.id}`}>{cf.field_name}</SelectItem>
                    ))}
                  </>
                )}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground text-xs">offset</span>
            <Input
              type="number"
              className="h-8 w-20 text-sm"
              value={conditions.trigger_date_offset ?? 0}
              onChange={(e) => setCondition("trigger_date_offset", parseInt(e.target.value) || 0)}
            />
            <span className="text-muted-foreground text-xs">
              days {(conditions.trigger_date_offset ?? 0) < 0 ? "before" : (conditions.trigger_date_offset ?? 0) > 0 ? "after" : "(on the day)"}
            </span>
          </div>
        );
      }

      case "number_input":
        return (
          <Input
            type="number"
            min={1}
            className="h-8 w-20 text-sm"
            placeholder="#"
            value={conditions.trigger_days ?? ""}
            onChange={(e) => setCondition("trigger_days", parseInt(e.target.value) || 0)}
          />
        );

      case "event_status":
        return (
          <Select value={conditions.trigger_event_status || ""} onValueChange={(v) => setCondition("trigger_event_status", v)}>
            <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_event_status ? "border-solid" : "border-dashed border-destructive/60")}>
              <SelectValue placeholder="Select status…" />
            </SelectTrigger>
            <SelectContent>
              {EVENT_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "rsvp_status":
        return (
          <Select value={conditions.trigger_rsvp_status || "any"} onValueChange={(v) => setCondition("trigger_rsvp_status", v)}>
            <SelectTrigger className="h-8 w-auto text-sm gap-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RSVP_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "form_select":
        return (
          <Select value={conditions.trigger_form_id || ""} onValueChange={(v) => setCondition("trigger_form_id", v || null)}>
            <SelectTrigger className={cn("h-8 w-auto text-sm gap-1.5", conditions.trigger_form_id ? "border-solid" : "border-dashed")}>
              <SelectValue placeholder="Any form (or pick one)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">Any Form</SelectItem>
              {forms.map((f) => (
                <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "payment_type":
        return (
          <Select value={conditions.trigger_payment_type || "any"} onValueChange={(v) => setCondition("trigger_payment_type", v)}>
            <SelectTrigger className="h-8 w-auto text-sm gap-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAYMENT_TYPES.map((p) => (
                <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );

      case "overdue_days":
      case "installment_days":
      case "expiry_days":
        return (
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              className="h-8 w-20 text-sm"
              placeholder="#"
              value={conditions.trigger_days ?? ""}
              onChange={(e) => setCondition("trigger_days", parseInt(e.target.value) || 0)}
            />
            <span className="text-muted-foreground text-xs">days</span>
          </div>
        );

      case "todo_due":
        return (
          <div className="flex flex-wrap items-center gap-2">
            <Select value={conditions.trigger_todo_condition || "overdue"} onValueChange={(v) => setCondition("trigger_todo_condition", v)}>
              <SelectTrigger className="h-8 w-auto text-sm gap-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TODO_DUE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {conditions.trigger_todo_condition === "due_in_x" && (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={1}
                  className="h-8 w-20 text-sm"
                  placeholder="#"
                  value={conditions.trigger_todo_days ?? ""}
                  onChange={(e) => setCondition("trigger_todo_days", parseInt(e.target.value) || 0)}
                />
                <span className="text-muted-foreground text-xs">days</span>
              </div>
            )}
          </div>
        );

      case "cron":
        return (
          <Input
            className="h-8 w-48 text-sm font-mono"
            placeholder="e.g. Every Monday at 9 AM"
            value={conditions.trigger_schedule || ""}
            onChange={(e) => setCondition("trigger_schedule", e.target.value)}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
      <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Trigger</span>
      <Select value={triggerValue} onValueChange={onTriggerChange}>
        <SelectTrigger className="h-8 w-auto min-w-[200px] text-sm border-dashed gap-1.5">
          <SelectValue placeholder="Select a trigger…" />
        </SelectTrigger>
        <SelectContent className="max-h-80">
          {TRIGGER_CATEGORIES.map((cat) => {
            const triggers = FLOW_TRIGGERS.filter((t) => t.category === cat.key);
            if (triggers.length === 0) return null;
            return (
              <div key={cat.key}>
                <div className="px-2 py-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  {cat.label}
                </div>
                {triggers.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </div>
            );
          })}
        </SelectContent>
      </Select>

      {triggerDef?.dynamicParam && (
        <>
          <span className="text-muted-foreground text-xs">—</span>
          {renderDynamicParam(triggerDef.dynamicParam)}
        </>
      )}
    </div>
  );
};

export default FlowTriggerPicker;
