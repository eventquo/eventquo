import { useState } from "react";
import { X, Search, Plus, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getTriggerDefV2, BEHAVIOR_VISUALS, type TriggerBehavior } from "@/lib/flow-triggers-v2";

interface TriggerConfigPanelProps {
  nodeId: string;
  triggerValue: string;
  behavior: TriggerBehavior;
  subOption?: string;
  selectedTagId?: string;
  selectedTagIds?: string[];
  selectedTagGroupId?: string;
  selectedLeadType?: string;
  selectedBookingPageIds?: string[];
  bookingPages?: { id: string; title: string }[];
  onBookingPagesChange?: (nodeId: string, ids: string[]) => void;
  eventTypes?: { id: string; name: string }[];
  selectedEventTypeIds?: string[];
  onEventTypesChange?: (nodeId: string, ids: string[]) => void;
  contactDateFields?: { id: string; field_name: string }[];
  selectedDateField?: string;
  dateOffsetDays?: number;
  annual?: boolean;
  onDateConfigChange?: (nodeId: string, patch: { dateField?: string; dateOffsetDays?: number; annual?: boolean }) => void;
  forms?: { id: string; name: string; form_type?: string }[];
  selectedFormType?: string;
  selectedFormIds?: string[];
  onFormFilterChange?: (nodeId: string, formType: string, formIds: string[]) => void;
  tags: { id: string; name: string; color: string; group_id?: string | null }[];
  tagGroups?: { id: string; name: string; color: string }[];
  leadTypes?: { value: string; label: string }[];
  onBehaviorChange: (nodeId: string, behavior: TriggerBehavior) => void;
  onSubOptionChange: (nodeId: string, subOption: string) => void;
  onTagChange: (nodeId: string, tagId: string) => void;
  onTagsChange?: (nodeId: string, tagIds: string[]) => void;
  onTagGroupChange?: (nodeId: string, tagGroupId: string) => void;
  onLeadTypeChange?: (nodeId: string, leadType: string) => void;
  onLabelChange: (nodeId: string, label: string) => void;
  onDelete: (nodeId: string) => void;
  onClose: () => void;
}

const TriggerConfigPanel = ({
  nodeId, triggerValue, behavior, subOption, selectedTagId, selectedTagIds,
  selectedTagGroupId, selectedLeadType,
  selectedBookingPageIds = [], bookingPages = [], onBookingPagesChange,
  eventTypes = [], selectedEventTypeIds = [], onEventTypesChange,
  contactDateFields = [], selectedDateField, dateOffsetDays = 0, annual = false, onDateConfigChange,
  forms = [], selectedFormType = "all", selectedFormIds = [], onFormFilterChange,
  tags, tagGroups = [], leadTypes = [],
  onBehaviorChange, onSubOptionChange, onTagChange, onTagsChange,
  onTagGroupChange, onLeadTypeChange,
  onLabelChange, onDelete, onClose,
}: TriggerConfigPanelProps) => {
  const [tagSearch, setTagSearch] = useState("");
  const [tagPickerMode, setTagPickerMode] = useState<"tags" | "group">(
    selectedTagGroupId ? "group" : "tags"
  );
  const triggerDef = getTriggerDefV2(triggerValue);

  if (!triggerDef) return null;

  // Support both legacy single tag and new multi-tag
  const activeTagIds: string[] = selectedTagIds?.length ? selectedTagIds : (selectedTagId ? [selectedTagId] : []);

  const handleAddTag = (tagId: string) => {
    const updated = [...activeTagIds, tagId];
    if (onTagsChange) {
      onTagsChange(nodeId, updated);
    } else {
      onTagChange(nodeId, tagId);
    }
    setTagSearch("");
  };

  const handleRemoveTag = (tagId: string) => {
    const updated = activeTagIds.filter(id => id !== tagId);
    if (onTagsChange) {
      onTagsChange(nodeId, updated);
    } else {
      onTagChange(nodeId, updated[0] || "");
    }
  };

  return (
    <div className="w-[400px] border-l border-border bg-card flex flex-col shrink-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <p className="text-sm font-semibold text-foreground">Trigger Configuration</p>
        <button onClick={onClose} className="p-1 rounded-md hover:bg-muted transition-colors">
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {/* Trigger type display */}
        <div className="p-3 rounded-xl bg-muted/50 border border-border">
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider mb-1">Event</p>
          <p className="text-sm font-semibold text-foreground">{triggerDef.label}</p>
        </div>

        {/* Behavior selector — CRITICAL */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Trigger Behavior</p>
          <div className="space-y-2">
            {(["start", "pull", "stop"] as TriggerBehavior[]).map((b) => {
              const visual = BEHAVIOR_VISUALS[b];
              const isSelected = behavior === b;
              return (
                <button
                  key={b}
                  onClick={() => onBehaviorChange(nodeId, b)}
                  className={cn(
                    "w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left",
                    isSelected
                      ? b === "start"
                        ? "border-emerald-500 bg-emerald-500/10"
                        : b === "pull"
                          ? "border-amber-500 bg-amber-500/10"
                          : "border-red-500 bg-red-500/10"
                      : "border-border hover:border-muted-foreground/30 bg-background"
                  )}
                >
                  {/* Shape indicator */}
                  <div className={cn(
                    "w-10 h-10 shrink-0 flex items-center justify-center",
                    b === "start" && "rounded-full",
                    b === "stop" && "rounded-lg",
                  )}>
                    {b === "start" && (
                      <div className={cn(
                        "w-8 h-8 rounded-full border-2 flex items-center justify-center",
                        isSelected ? "border-emerald-500 bg-emerald-500/20" : "border-muted-foreground/30"
                      )}>
                        <div className={cn("w-3 h-3 rounded-full", isSelected ? "bg-emerald-500" : "bg-muted-foreground/30")} />
                      </div>
                    )}
                    {b === "pull" && (
                      <svg viewBox="0 0 40 30" className="w-8 h-6" fill="none">
                        <path
                          d="M5,2 L28,2 L38,15 L28,28 L5,28 L15,15 Z"
                          className={cn(
                            "stroke-2",
                            isSelected ? "fill-amber-500/20 stroke-amber-500" : "fill-muted/30 stroke-muted-foreground/30"
                          )}
                        />
                      </svg>
                    )}
                    {b === "stop" && (
                      <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none">
                        <polygon
                          points="12,2 28,2 38,12 38,28 28,38 12,38 2,28 2,12"
                          className={cn(
                            "stroke-2",
                            isSelected ? "fill-red-500/20 stroke-red-500" : "fill-muted/30 stroke-muted-foreground/30"
                          )}
                        />
                      </svg>
                    )}
                  </div>

                  <div className="min-w-0">
                    <p className={cn(
                      "text-sm font-semibold",
                      isSelected
                        ? b === "start" ? "text-emerald-700 dark:text-emerald-400"
                          : b === "pull" ? "text-amber-700 dark:text-amber-400"
                            : "text-red-700 dark:text-red-400"
                        : "text-foreground"
                    )}>
                      {visual.label}
                    </p>
                    <p className="text-[11px] text-muted-foreground leading-snug">{visual.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-options (toggle or dropdown) */}
        {triggerDef.subOptions && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {triggerDef.subOptionLabel || "Option"}
            </p>
            {triggerDef.subOptionType === "toggle" ? (
              <div className="flex gap-2">
                {triggerDef.subOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => onSubOptionChange(nodeId, opt.value)}
                    className={cn(
                      "flex-1 py-2.5 px-3 rounded-xl border-2 text-xs font-semibold transition-all",
                      subOption === opt.value
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border hover:border-primary/30 text-muted-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : (
              <Select value={subOption || ""} onValueChange={(v) => onSubOptionChange(nodeId, v)}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Select..." />
                </SelectTrigger>
                <SelectContent>
                  {triggerDef.subOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        )}

        {/* Tag selector — supports specific tags OR a tag group */}
        {(triggerDef.dynamicParam === "tag_select" || triggerDef.dynamicParam === "tag_or_group_select") && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {triggerDef.dynamicLabel || "Select Tags"}
            </p>

            {triggerDef.dynamicParam === "tag_or_group_select" && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    setTagPickerMode("tags");
                    if (selectedTagGroupId && onTagGroupChange) onTagGroupChange(nodeId, "");
                  }}
                  className={cn(
                    "py-1.5 px-2 rounded-lg border-2 text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5",
                    tagPickerMode === "tags"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border hover:border-primary/30 text-muted-foreground"
                  )}
                >
                  <Plus className="w-3 h-3" /> Specific Tag(s)
                </button>
                <button
                  onClick={() => {
                    setTagPickerMode("group");
                    if (activeTagIds.length > 0) {
                      if (onTagsChange) onTagsChange(nodeId, []);
                      else onTagChange(nodeId, "");
                    }
                  }}
                  className={cn(
                    "py-1.5 px-2 rounded-lg border-2 text-[11px] font-semibold transition-all flex items-center justify-center gap-1.5",
                    tagPickerMode === "group"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border hover:border-primary/30 text-muted-foreground"
                  )}
                >
                  <Layers className="w-3 h-3" /> Tag Group
                </button>
              </div>
            )}

            {triggerDef.dynamicParam === "tag_or_group_select" && tagPickerMode === "group" ? (
              <>
                <Select
                  value={selectedTagGroupId || ""}
                  onValueChange={(v) => onTagGroupChange?.(nodeId, v)}
                >
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Select a tag group…" />
                  </SelectTrigger>
                  <SelectContent>
                    {tagGroups.length === 0 && (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">No tag groups yet</div>
                    )}
                    {tagGroups.map((g) => {
                      const count = tags.filter(t => t.group_id === g.id).length;
                      return (
                        <SelectItem key={g.id} value={g.id}>
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ background: g.color }} />
                            {g.name}
                            <span className="text-[10px] text-muted-foreground ml-1">({count} tags)</span>
                          </div>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  Any tag in this group will trigger the flow.
                </p>
              </>
            ) : (
              <>
                {activeTagIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-muted/50 border border-border">
                    {activeTagIds.map(tid => {
                      const tag = tags.find(t => t.id === tid);
                      if (!tag) return null;
                      return (
                        <Badge key={tid} variant="secondary" className="gap-1.5 pr-1 text-xs">
                          <div className="w-2 h-2 rounded-full" style={{ background: tag.color }} />
                          {tag.name}
                          <button onClick={() => handleRemoveTag(tid)} className="hover:text-destructive ml-1">
                            <X className="w-3 h-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                )}
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search tags…"
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                {(tagSearch.trim() || activeTagIds.length === 0) && (
                  <div className="flex flex-wrap gap-1 max-h-40 overflow-y-auto p-2 rounded-lg border border-border bg-background">
                    {tags
                      .filter(t => !activeTagIds.includes(t.id) && (!tagSearch.trim() || t.name.toLowerCase().includes(tagSearch.toLowerCase())))
                      .slice(0, 20)
                      .map(tag => (
                        <button
                          key={tag.id}
                          onClick={() => handleAddTag(tag.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border border-border bg-background hover:border-primary/60 hover:bg-primary/5 transition-all"
                        >
                          <div className="w-1.5 h-1.5 rounded-full" style={{ background: tag.color }} />
                          {tag.name}
                          <Plus className="w-2.5 h-2.5 text-muted-foreground" />
                        </button>
                      ))}
                    {tags.filter(t => !activeTagIds.includes(t.id) && (!tagSearch.trim() || t.name.toLowerCase().includes(tagSearch.toLowerCase()))).length === 0 && (
                      <span className="text-xs text-muted-foreground px-1 py-0.5">No matching tags</span>
                    )}
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">Contacts with <strong>any</strong> of the selected tags will trigger this flow.</p>
              </>
            )}
          </div>
        )}

        {/* Lead Type selector */}
        {triggerDef.dynamicParam === "lead_type_select" && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {triggerDef.dynamicLabel || "Select Lead Type"}
            </p>
            <Select
              value={selectedLeadType ?? "__any__"}
              onValueChange={(v) => onLeadTypeChange?.(nodeId, v === "__any__" ? "" : v)}
            >
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="Any lead type change" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__any__">Any change</SelectItem>
                {leadTypes.map((lt) => (
                  <SelectItem key={lt.value} value={lt.value}>{lt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">
              {selectedLeadType
                ? "Fires when a contact's lead type changes to the selected value."
                : "Fires whenever a contact's lead type changes."}
            </p>
          </div>
        )}

        {/* Appointment type selector */}
        {triggerDef.dynamicParam === "appointment_type_select" && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {triggerDef.dynamicLabel || "Appointment Type"}
            </p>
            {bookingPages.length === 0 ? (
              <p className="text-xs text-muted-foreground">No appointment types yet. Create one in the Appointments module.</p>
            ) : (
              <div className="space-y-1.5 p-2 rounded-lg border border-border bg-background max-h-56 overflow-y-auto">
                <button
                  onClick={() => onBookingPagesChange?.(nodeId, [])}
                  className={cn(
                    "w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                    selectedBookingPageIds.length === 0 ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground"
                  )}
                >
                  Any appointment type
                </button>
                {bookingPages.map((bp) => {
                  const on = selectedBookingPageIds.includes(bp.id);
                  return (
                    <button
                      key={bp.id}
                      onClick={() => onBookingPagesChange?.(nodeId, on ? selectedBookingPageIds.filter(i => i !== bp.id) : [...selectedBookingPageIds, bp.id])}
                      className={cn(
                        "w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between",
                        on ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground"
                      )}
                    >
                      {bp.title}
                      {on && <X className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">
              {selectedBookingPageIds.length ? "Only appointments of the selected type(s) will trigger this flow." : "Any appointment type will trigger this flow."}
            </p>
          </div>
        )}

        {triggerDef.dynamicParam === "contact_date_select" && (() => {
          const mode = dateOffsetDays === 0 ? "on" : dateOffsetDays < 0 ? "before" : "after";
          const days = Math.abs(dateOffsetDays) || 1;
          const setTiming = (m: string, d: number) => onDateConfigChange?.(nodeId, { dateOffsetDays: m === "on" ? 0 : m === "before" ? -d : d });
          return (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Date field</p>
              <Select value={selectedDateField || ""} onValueChange={(v) => onDateConfigChange?.(nodeId, { dateField: v })}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Choose a contact date" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="created_at">Contact Created Date</SelectItem>
                  {contactDateFields.map(f => <SelectItem key={f.id} value={`custom:${f.id}`}>{f.field_name}</SelectItem>)}
                </SelectContent>
              </Select>
              {contactDateFields.length === 0 && <p className="text-[10px] text-muted-foreground">Add date fields for contacts in Settings → Custom Fields to see them here.</p>}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">When</p>
              <div className="grid grid-cols-3 gap-1.5">
                {[{ v: "before", l: "Before" }, { v: "on", l: "On the day" }, { v: "after", l: "After" }].map(o => (
                  <button key={o.v} onClick={() => setTiming(o.v, days)}
                    className={cn("py-1.5 px-2 rounded-lg border-2 text-[11px] font-semibold transition-all",
                      mode === o.v ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/30 text-muted-foreground")}>{o.l}</button>
                ))}
              </div>
              {mode !== "on" && (
                <div className="flex items-center gap-2">
                  <Input type="number" min={1} max={365} value={days} className="h-9 w-24 text-base md:text-sm"
                    onChange={(e) => setTiming(mode, Math.max(1, Math.min(365, parseInt(e.target.value) || 1)))} />
                  <span className="text-xs text-muted-foreground">days {mode} the date</span>
                </div>
              )}
            </div>
            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-border bg-background cursor-pointer">
              <input type="checkbox" checked={annual} onChange={(e) => onDateConfigChange?.(nodeId, { annual: e.target.checked })} className="mt-0.5" />
              <span>
                <span className="block text-xs font-semibold text-foreground">Repeat every year</span>
                <span className="block text-[10px] text-muted-foreground">Matches month and day only, for birthdays and anniversaries.</span>
              </span>
            </label>
          </div>
          );
        })()}

        {triggerDef.dynamicParam === "event_type_select" && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{triggerDef.dynamicLabel || "Event type"}</p>
            <div className="space-y-1 p-2 rounded-lg border border-border bg-background max-h-56 overflow-y-auto">
              <button onClick={() => onEventTypesChange?.(nodeId, [])}
                className={cn("w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                  selectedEventTypeIds.length === 0 ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground")}>
                Any event type
              </button>
              {eventTypes.length === 0 && <p className="px-2.5 py-1.5 text-xs text-muted-foreground">No event types yet. Add them in Settings.</p>}
              {eventTypes.map(t => {
                const on = selectedEventTypeIds.includes(t.id);
                return (
                  <button key={t.id}
                    onClick={() => onEventTypesChange?.(nodeId, on ? selectedEventTypeIds.filter(i => i !== t.id) : [...selectedEventTypeIds, t.id])}
                    className={cn("w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between gap-2",
                      on ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground")}>
                    <span className="truncate">{t.name}</span>
                    {on && <X className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {triggerDef.dynamicParam === "form_select" && (() => {
          const visible = forms.filter(f => selectedFormType === "all" || f.form_type === selectedFormType);
          return (
          <div className="space-y-2">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{triggerDef.dynamicLabel || "Which forms"}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {[{ v: "all", l: "All" }, { v: "internal", l: "Internal" }, { v: "external", l: "External" }].map(o => (
                <button key={o.v}
                  onClick={() => onFormFilterChange?.(nodeId, o.v, selectedFormIds.filter(id => o.v === "all" || forms.find(f => f.id === id)?.form_type === o.v))}
                  className={cn("py-1.5 px-2 rounded-lg border-2 text-[11px] font-semibold transition-all",
                    selectedFormType === o.v ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-primary/30 text-muted-foreground")}
                >{o.l}</button>
              ))}
            </div>
            <div className="space-y-1 p-2 rounded-lg border border-border bg-background max-h-56 overflow-y-auto">
              <button onClick={() => onFormFilterChange?.(nodeId, selectedFormType, [])}
                className={cn("w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                  selectedFormIds.length === 0 ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground")}>
                Any {selectedFormType === "all" ? "" : selectedFormType + " "}form
              </button>
              {visible.length === 0 && <p className="px-2.5 py-1.5 text-xs text-muted-foreground">No forms found</p>}
              {visible.map(f => {
                const on = selectedFormIds.includes(f.id);
                return (
                  <button key={f.id}
                    onClick={() => onFormFilterChange?.(nodeId, selectedFormType, on ? selectedFormIds.filter(i => i !== f.id) : [...selectedFormIds, f.id])}
                    className={cn("w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center justify-between gap-2",
                      on ? "bg-primary/10 text-primary" : "hover:bg-muted text-foreground")}>
                    <span className="truncate">{f.name}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] text-muted-foreground capitalize">{f.form_type}</span>
                      {on && <X className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground">
              {selectedFormIds.length ? "Only the selected form(s) will trigger this flow." : "Any matching form will trigger this flow."}
            </p>
          </div>
          );
        })()}

        {/* Stop behavior warning */}
        {behavior === "stop" && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-300/30">
            <p className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">⚠ Permanent Removal</p>
            <p className="text-[11px] text-red-600/80 dark:text-red-400/80 leading-relaxed">
              When this trigger fires, the contact will be permanently removed from this flow and cannot be re-added.
            </p>
          </div>
        )}

        {/* Delete trigger */}
        <div className="pt-3 border-t border-border">
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(nodeId)}
            className="w-full"
          >
            Delete Trigger
          </Button>
        </div>
      </div>
    </div>
  );
};

export default TriggerConfigPanel;
