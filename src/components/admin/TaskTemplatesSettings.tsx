import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Plus, Trash2, Pencil, GripVertical, FileText, ChevronDown, ChevronRight, Upload } from "lucide-react";
import { toast } from "sonner";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import TaskTemplateCsvImportDialog from "./TaskTemplateCsvImportDialog";

interface Template {
  id: string;
  name: string;
  org_id: string;
  created_at: string;
}

interface TemplateItem {
  id: string;
  template_id: string;
  title: string;
  description: string | null;
  assignee_label: string;
  days_before_event: number;
  priority: string;
  category: string;
  sort_order: number;
}

const PRIORITIES = ["low", "medium", "high", "urgent"];
const CATEGORIES = ["General", "Planning", "Logistics", "Design", "Communication", "Budget", "Vendors"];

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

  const fetchTemplates = useCallback(async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("event_task_templates" as any).select("*").eq("org_id", orgId).order("created_at") as any);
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
    setEditItem(null);
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !orgId) return;
    e.target.value = "";

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) { toast.error("CSV must have a header row and at least one data row"); return; }

    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
    const titleIdx = headers.findIndex(h => ["title", "task", "task title", "name"].includes(h));
    const assigneeIdx = headers.findIndex(h => ["assignee", "assignee role", "assignee_label", "role", "assigned to"].includes(h));
    const daysIdx = headers.findIndex(h => ["days before event", "days_before_event", "days before", "days", "due days"].includes(h));
    const priorityIdx = headers.findIndex(h => ["priority"].includes(h));
    const categoryIdx = headers.findIndex(h => ["category"].includes(h));
    const descIdx = headers.findIndex(h => ["description", "desc", "details", "notes"].includes(h));

    if (titleIdx === -1) { toast.error("CSV must have a 'Title' column"); return; }

    // Derive template name from file name
    const baseName = file.name.replace(/\.csv$/i, "").replace(/[_-]/g, " ").replace(/\b\w/g, c => c.toUpperCase());

    setSaving(true);
    const { data: tpl, error: tplErr } = await (supabase
      .from("event_task_templates" as any)
      .insert({ name: baseName, org_id: orgId })
      .select()
      .single() as any);

    if (tplErr || !tpl) { toast.error("Failed to create template"); setSaving(false); return; }

    const parseCsvLine = (line: string): string[] => {
      const result: string[] = [];
      let current = "";
      let inQuotes = false;
      for (const ch of line) {
        if (ch === '"') { inQuotes = !inQuotes; }
        else if (ch === "," && !inQuotes) { result.push(current.trim()); current = ""; }
        else { current += ch; }
      }
      result.push(current.trim());
      return result;
    };

    const rows = lines.slice(1).map(l => parseCsvLine(l));
    const itemsToInsert = rows
      .filter(cols => cols[titleIdx]?.trim())
      .map((cols, idx) => ({
        template_id: (tpl as any).id,
        title: cols[titleIdx]?.trim() || "Untitled",
        description: descIdx >= 0 ? cols[descIdx]?.trim() || null : null,
        assignee_label: assigneeIdx >= 0 ? cols[assigneeIdx]?.trim() || "Planner" : "Planner",
        days_before_event: daysIdx >= 0 ? parseInt(cols[daysIdx]) || 7 : 7,
        priority: priorityIdx >= 0 && PRIORITIES.includes(cols[priorityIdx]?.trim().toLowerCase()) ? cols[priorityIdx].trim().toLowerCase() : "medium",
        category: categoryIdx >= 0 && CATEGORIES.includes(cols[categoryIdx]?.trim()) ? cols[categoryIdx].trim() : "General",
        sort_order: idx,
      }));

    if (itemsToInsert.length > 0) {
      await (supabase.from("event_task_template_items" as any).insert(itemsToInsert) as any);
    }

    setSaving(false);
    toast.success(`Imported "${baseName}" with ${itemsToInsert.length} task${itemsToInsert.length !== 1 ? "s" : ""}`);
    fetchTemplates();
    setExpandedId((tpl as any).id);
    fetchItems((tpl as any).id);
  };

  const openEditItem = (item: TemplateItem) => {
    setEditItem(item);
    setItemTitle(item.title);
    setItemDescription(item.description || "");
    setItemAssignee(item.assignee_label);
    setItemDays(item.days_before_event);
    setItemPriority(item.priority);
    setItemCategory(item.category);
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

  const toggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      if (!items[id]) fetchItems(id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Event Task Templates</h2>
          <p className="text-sm text-muted-foreground">Create reusable task checklists for events. Assign role labels and due dates relative to the event date.</p>
        </div>
        <div className="flex items-center gap-2">
          <input ref={csvInputRef} type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
          <Button size="sm" variant="outline" onClick={() => csvInputRef.current?.click()} disabled={saving} className="gap-1.5">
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
          {templates.map(t => (
            <Collapsible key={t.id} open={expandedId === t.id} onOpenChange={() => toggleExpand(t.id)}>
              <div className="rounded-xl border bg-card overflow-hidden">
                <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-3">
                    {expandedId === t.id ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                    <span className="font-medium text-sm text-foreground">{t.name}</span>
                    <span className="text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                      {items[t.id]?.length ?? "…"} tasks
                    </span>
                  </div>
                  <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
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
                            <span>📅 {item.days_before_event} days before event</span>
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
          ))}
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

      {/* Add/Edit Item Dialog */}
      <Dialog open={!!showItemForm} onOpenChange={() => { setShowItemForm(null); resetItemForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editItem ? "Edit Template Task" : "Add Template Task"}</DialogTitle>
            <DialogDescription>Define the task, who it's for, and when it's due relative to the event date.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-foreground">Task Title *</label>
              <Input value={itemTitle} onChange={e => setItemTitle(e.target.value)} placeholder="e.g. Confirm final headcount" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Description</label>
              <Input value={itemDescription} onChange={e => setItemDescription(e.target.value)} placeholder="Optional details" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Assignee Role</label>
              <Input value={itemAssignee} onChange={e => setItemAssignee(e.target.value)} placeholder="e.g. Groom, Contact 1, Planner" />
              <p className="text-[11px] text-muted-foreground mt-1">A label describing who this task is for. You'll map it to a real person when applying to an event.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-foreground">Days Before Event</label>
                <Input type="number" min={0} value={itemDays} onChange={e => setItemDays(parseInt(e.target.value) || 0)} />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Priority</label>
                <Select value={itemPriority} onValueChange={setItemPriority}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{PRIORITIES.map(p => <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Category</label>
              <Select value={itemCategory} onValueChange={setItemCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowItemForm(null); resetItemForm(); }}>Cancel</Button>
            <Button onClick={() => showItemForm && saveItem(showItemForm)} disabled={saving || !itemTitle.trim()}>
              {saving ? "Saving…" : editItem ? "Update" : "Add Task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TaskTemplatesSettings;
