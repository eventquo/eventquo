import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Plus, Trash2, Pencil, GripVertical, FileText, ChevronDown, ChevronRight, Upload, Download } from "lucide-react";
import { toast } from "sonner";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import TaskTemplateCsvImportDialog from "./TaskTemplateCsvImportDialog";
import RichTextEditor from "./RichTextEditor";
import { isDueImmediate, isDaysAfterEvent, decodeDaysAfter, encodeDaysAfter, dueDateLabel, getDueMode, getDueNumber, DUE_IMMEDIATE } from "@/utils/taskDueDateEncoding";
import PartnerInfoCard from "@/components/partner/PartnerInfoCard";
import PartnerBadge from "@/components/partner/PartnerBadge";
import { usePartnerInfoForTemplates } from "@/hooks/usePartnerTemplates";
import PartnerPublishMenu from "@/components/partner/PartnerPublishMenu";

interface Template {
  id: string;
  name: string;
  org_id: string | null;
  created_at: string;
  partner_id?: string | null;
}

interface TemplateItem {
  id: string;
  template_id: string;
  title: string;
  description: string | null;
  assignee_label: string;
  days_before_event: number;
  relative_to: string;
  priority: string;
  category: string;
  sort_order: number;
}

const PRIORITIES = ["low", "medium", "high", "urgent"];
const CATEGORIES = ["General", "Planning", "Logistics", "Design", "Communication", "Budget", "Companies"];

const TaskTemplatesSettings = () => {
  const { orgId } = useOrgId();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [items, setItems] = useState<Record<string, TemplateItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editTemplate, setEditTemplate] = useState<Template | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showCsvImport, setShowCsvImport] = useState(false);

  // Item form state
  const [showItemForm, setShowItemForm] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<TemplateItem | null>(null);
  const [itemTitle, setItemTitle] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemAssignee, setItemAssignee] = useState("Planner");
  const [itemDays, setItemDays] = useState(7);
  const [itemPriority, setItemPriority] = useState("medium");
  const [itemCategory, setItemCategory] = useState("General");
  const [itemRelativeTo, setItemRelativeTo] = useState("event_date");

  const fetchTemplates = useCallback(async () => {
    if (!orgId) return;
    // Returns own-org templates AND partner templates the org has access to (via RLS).
    const { data } = await (supabase.from("event_task_templates" as any).select("*").or(`org_id.eq.${orgId},partner_id.not.is.null`).order("created_at") as any);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  }, [orgId]);

  const fetchItems = useCallback(async (templateId: string) => {
    const { data } = await (supabase.from("event_task_template_items" as any).select("*").eq("template_id", templateId).order("sort_order") as any);
    setItems(prev => ({ ...prev, [templateId]: (data as TemplateItem[]) || [] }));
  }, []);

  useEffect(() => { fetchTemplates(); }, [fetchTemplates]);

  const saveTemplate = async () => {
    if (!templateName.trim() || !orgId) return;
    setSaving(true);
    if (editTemplate) {
      await (supabase.from("event_task_templates" as any).update({ name: templateName.trim() }).eq("id", editTemplate.id) as any);
      toast.success("Template updated");
    } else {
      await (supabase.from("event_task_templates" as any).insert({ name: templateName.trim(), org_id: orgId }) as any);
      toast.success("Template created");
    }
    setSaving(false);
    setShowAdd(false);
    setEditTemplate(null);
    setTemplateName("");
    fetchTemplates();
  };

  const deleteTemplate = async (id: string) => {
    if (!window.confirm("Delete this template and all its tasks?")) return;
    await (supabase.from("event_task_templates" as any).delete().eq("id", id) as any);
    toast.success("Template deleted");
    fetchTemplates();
  };

  const resetItemForm = () => {
    setItemTitle("");
    setItemDescription("");
    setItemAssignee("Planner");
    setItemDays(7);
    setItemPriority("medium");
    setItemCategory("General");
    setItemRelativeTo("event_date");
    setEditItem(null);
  };

  // CSV import is now handled by TaskTemplateCsvImportDialog

  const openEditItem = (item: TemplateItem) => {
    setEditItem(item);
    setItemTitle(item.title);
    setItemDescription(item.description || "");
    setItemAssignee(item.assignee_label);
    setItemDays(item.days_before_event);
    setItemPriority(item.priority);
    setItemCategory(item.category);
    setItemRelativeTo(item.relative_to || "event_date");
    setShowItemForm(item.template_id);
  };

  const saveItem = async (templateId: string) => {
    if (!itemTitle.trim()) return;
    setSaving(true);
    const payload: any = {
      template_id: templateId,
      title: itemTitle.trim(),
      description: itemDescription.trim() || null,
      assignee_label: itemAssignee.trim() || "Planner",
      days_before_event: itemDays,
      priority: itemPriority,
      category: itemCategory,
      relative_to: itemRelativeTo,
      sort_order: (items[templateId]?.length || 0),
    };
    if (editItem) {
      await (supabase.from("event_task_template_items" as any).update(payload).eq("id", editItem.id) as any);
      toast.success("Task updated");
    } else {
      await (supabase.from("event_task_template_items" as any).insert(payload) as any);
      toast.success("Task added");
    }
    setSaving(false);
    setShowItemForm(null);
    resetItemForm();
    fetchItems(templateId);
  };

  const deleteItem = async (templateId: string, itemId: string) => {
    await (supabase.from("event_task_template_items" as any).delete().eq("id", itemId) as any);
    toast.success("Task removed");
    fetchItems(templateId);
  };

  const exportTemplateCsv = async (template: Template) => {
    let templateItems = items[template.id];
    if (!templateItems) {
      const { data } = await (supabase.from("event_task_template_items" as any).select("*").eq("template_id", template.id).order("sort_order") as any);
      templateItems = (data as TemplateItem[]) || [];
    }
    const headers = ["Title", "Description", "Assignee Role", "Days Before Event", "Days After Event", "Priority", "Category", "Relative To"];
    const escCsv = (v: string) => {
      if (v.includes(",") || v.includes('"') || v.includes("\n")) return `"${v.replace(/"/g, '""')}"`;
      return v;
    };
    const stripHtml = (html: string) => {
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      return tmp.textContent || tmp.innerText || "";
    };
    const rows = templateItems.map(item => [
      escCsv(item.title),
      escCsv(stripHtml(item.description || "")),
      escCsv(item.assignee_label),
      isDueImmediate(item.days_before_event) ? "0" : isDaysAfterEvent(item.days_before_event) ? "" : String(item.days_before_event),
      isDaysAfterEvent(item.days_before_event) ? String(decodeDaysAfter(item.days_before_event)) : "",
      item.priority,
      item.category,
      item.relative_to || "event_date",
    ].join(","));
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${template.name.replace(/[^a-zA-Z0-9 ]/g, "").replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Template exported");
  };

  const toggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      if (!items[id]) fetchItems(id);
    }
  };

  const partnerInfos = usePartnerInfoForTemplates(templates.map(t => t.partner_id));
  const partnerById = new Map(partnerInfos.map(p => [p.id, p]));
  const sortedTemplates = [...templates].sort((a, b) => (a.partner_id ? -1 : 1) - (b.partner_id ? -1 : 1));

  return (
    <div className={partnerInfos.length ? "grid gap-6 lg:grid-cols-[1fr_320px]" : ""}>
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Event Task Templates</h2>
          <p className="text-sm text-muted-foreground">Create reusable task checklists for events. Assign role labels and due dates relative to the event date.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowCsvImport(true)} disabled={saving} className="gap-1.5">
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </Button>
          <Button size="sm" onClick={() => { setTemplateName(""); setEditTemplate(null); setShowAdd(true); }} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> New Template
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : templates.length === 0 ? (
        <div className="rounded-xl border bg-card p-10 text-center">
          <FileText className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No templates yet. Create one to speed up your event planning.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedTemplates.map(t => {
            const partner = t.partner_id ? partnerById.get(t.partner_id) : null;
            return (
            <Collapsible key={t.id} open={expandedId === t.id} onOpenChange={() => toggleExpand(t.id)}>
              <div
                className="rounded-xl border bg-card overflow-hidden"
                style={partner ? { borderColor: `${partner.badge_color}55`, background: `linear-gradient(135deg, ${partner.badge_color}08, transparent)` } : undefined}
              >
                <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-3">
                    {expandedId === t.id ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                    <span className="font-medium text-sm text-foreground">{t.name}</span>
                    {partner && <PartnerBadge label={partner.badge_label} color={partner.badge_color} />}
                    <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                      {items[t.id]?.length ?? "…"} tasks
                    </span>
                  </div>
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                    <PartnerPublishMenu
                      table="event_task_templates"
                      rowId={t.id}
                      partnerId={t.partner_id}
                      visibleToAll={(t as any).visible_to_all}
                      onChanged={fetchTemplates}
                    />
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => exportTemplateCsv(t)} title="Export CSV">
                      <Download className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditTemplate(t); setTemplateName(t.name); setShowAdd(true); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteTemplate(t.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="border-t px-4 py-3 space-y-2">
                    {(items[t.id] || []).map(item => (
                      <div key={item.id} className="flex items-center gap-3 px-3 py-2.5 rounded-lg border bg-background group">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-foreground">{item.title}</span>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted rounded-full px-2 py-0.5">{item.priority}</span>
                            {item.category !== "General" && (
                              <span className="text-[10px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">{item.category}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                            <span>👤 {item.assignee_label}</span>
                            <span>📅 {dueDateLabel(item.days_before_event)}{item.relative_to === "creation_date" ? " (from creation)" : ""}</span>
                          </div>
                          {item.description && <p className="text-[11px] text-muted-foreground mt-0.5 truncate">{item.description}</p>}
                        </div>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditItem(item)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => deleteItem(t.id, item.id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-xs w-full justify-center"
                      onClick={() => { resetItemForm(); setShowItemForm(t.id); }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Task to Template
                    </Button>
                  </div>
                </CollapsibleContent>
              </div>
            </Collapsible>
            );
          })}
        </div>
      )}

      {/* Template Name Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editTemplate ? "Rename Template" : "New Task Template"}</DialogTitle>
            <DialogDescription>Give your template a descriptive name (e.g. "Wedding Day Checklist")</DialogDescription>
          </DialogHeader>
          <Input value={templateName} onChange={e => setTemplateName(e.target.value)} placeholder="Template name" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button onClick={saveTemplate} disabled={saving || !templateName.trim()}>{saving ? "Saving…" : editTemplate ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Item Sheet */}
      <Sheet open={!!showItemForm} onOpenChange={() => { setShowItemForm(null); resetItemForm(); }}>
        <SheetContent className="w-[900px] sm:max-w-[900px] flex flex-col">
          <SheetHeader>
            <SheetTitle>{editItem ? "Edit Template Task" : "Add Template Task"}</SheetTitle>
            <SheetDescription>Define the task, who it's for, and when it's due relative to the event date.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 flex flex-col gap-4 mt-4">
            <div>
              <label className="text-sm font-medium text-foreground">Task Title *</label>
              <Input value={itemTitle} onChange={e => setItemTitle(e.target.value)} placeholder="e.g. Confirm final headcount" />
            </div>
            <div className="flex-1 flex flex-col min-h-0">
              <label className="text-sm font-medium text-foreground mb-1 block">Description</label>
              <div className="flex-1 min-h-[120px] overflow-y-auto rounded-md border">
                <RichTextEditor content={itemDescription} onChange={setItemDescription} placeholder="Optional details…" compact />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Assignee Role</label>
              <Input value={itemAssignee} onChange={e => setItemAssignee(e.target.value)} placeholder="e.g. Groom, Contact 1, Planner" />
              <p className="text-[11px] text-muted-foreground mt-1">A label describing who this task is for. You'll map it to a real person when applying to an event.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
              <label className="text-sm font-medium text-foreground">Due</label>
                <Select value={getDueMode(itemDays)} onValueChange={(v) => {
                  if (v === "immediate") setItemDays(DUE_IMMEDIATE);
                  else if (v === "after") setItemDays(encodeDaysAfter(1));
                  else setItemDays(7);
                }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="immediate">Immediately (on creation)</SelectItem>
                    <SelectItem value="before">Days before event</SelectItem>
                    <SelectItem value="after">Days after event</SelectItem>
                  </SelectContent>
                </Select>
                {getDueMode(itemDays) === "before" && (
                  <Input type="number" min={0} value={itemDays} onChange={e => setItemDays(parseInt(e.target.value) || 0)} className="mt-1.5" placeholder="Days before event" />
                )}
                {getDueMode(itemDays) === "after" && (
                  <Input type="number" min={0} value={getDueNumber(itemDays)} onChange={e => setItemDays(encodeDaysAfter(parseInt(e.target.value) || 0))} className="mt-1.5" placeholder="Days after event" />
                )}
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Priority</label>
                <Select value={itemPriority} onValueChange={setItemPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITIES.map(p => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-foreground">Category</label>
                <Select value={itemCategory} onValueChange={setItemCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Relative To</label>
                <Select value={itemRelativeTo} onValueChange={setItemRelativeTo}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="event_date">Event Date</SelectItem>
                    <SelectItem value="creation_date">Event Creation Date</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setShowItemForm(null); resetItemForm(); }}>Cancel</Button>
              <Button onClick={() => showItemForm && saveItem(showItemForm)} disabled={saving || !itemTitle.trim()}>
                {saving ? "Saving…" : editItem ? "Update" : "Add Task"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      <TaskTemplateCsvImportDialog
        open={showCsvImport}
        onOpenChange={setShowCsvImport}
        onImported={() => { fetchTemplates(); }}
      />
    </div>
    {partnerInfos.length > 0 && (
      <aside className="lg:block">
        <PartnerInfoCard partners={partnerInfos} />
      </aside>
    )}
    </div>
  );
};

export default TaskTemplatesSettings;
