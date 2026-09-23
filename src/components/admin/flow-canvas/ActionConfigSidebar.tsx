import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Badge } from "@/components/ui/badge";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  X as XIcon, Plus, Save, Loader2, Search, Calendar as CalendarIcon,
  Mail, Send, Phone, CheckSquare, Webhook, UserCog, Tag as TagIcon,
  XCircle, ArrowRightLeft, GitBranch, Bell, Users, StickyNote, Timer, Trash2,
} from "lucide-react";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import type { FolderAction } from "./FolderExpandedDialog";

// ── Local action option metadata (icons/colors) ──
const ACTION_META: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  delay: { label: "Delay / Wait", icon: Timer, color: "text-rose-600", bg: "bg-rose-500/10" },
  auto_email: { label: "Send Email", icon: Mail, color: "text-amber-600", bg: "bg-amber-500/10" },
  email: { label: "Send Email", icon: Mail, color: "text-amber-600", bg: "bg-amber-500/10" },
  auto_sms: { label: "Send Message", icon: Send, color: "text-fuchsia-600", bg: "bg-fuchsia-500/10" },
  sms: { label: "Send Message", icon: Send, color: "text-fuchsia-600", bg: "bg-fuchsia-500/10" },
  phone: { label: "Phone Call", icon: Phone, color: "text-green-600", bg: "bg-green-500/10" },
  todo: { label: "To Do", icon: CheckSquare, color: "text-orange-600", bg: "bg-orange-500/10" },
  webhook: { label: "Webhook", icon: Webhook, color: "text-cyan-600", bg: "bg-cyan-500/10" },
  update_contact: { label: "Update Contact", icon: UserCog, color: "text-indigo-600", bg: "bg-indigo-500/10" },
  add_tag: { label: "Add Tag", icon: TagIcon, color: "text-teal-600", bg: "bg-teal-500/10" },
  remove_tag: { label: "Remove Tag", icon: XCircle, color: "text-red-600", bg: "bg-red-500/10" },
  change_lead_type: { label: "Change Lead Type", icon: ArrowRightLeft, color: "text-sky-600", bg: "bg-sky-500/10" },
  change_pipeline_stage: { label: "Change Pipeline Stage", icon: GitBranch, color: "text-violet-600", bg: "bg-violet-500/10" },
  send_push: { label: "Push Notification", icon: Bell, color: "text-yellow-600", bg: "bg-yellow-500/10" },
  assign_member: { label: "Assign Team Member", icon: Users, color: "text-emerald-600", bg: "bg-emerald-500/10" },
  add_note: { label: "Add Note", icon: StickyNote, color: "text-lime-600", bg: "bg-lime-500/10" },
};

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

// Standard contact fields available for Update Contact action
const STANDARD_CONTACT_FIELDS: { value: string; label: string; type: "text" | "textarea" | "date" }[] = [
  { value: "first_name", label: "First Name", type: "text" },
  { value: "last_name", label: "Last Name", type: "text" },
  { value: "email", label: "Email", type: "text" },
  { value: "phone", label: "Phone", type: "text" },
  { value: "company_name", label: "Company", type: "text" },
  { value: "location", label: "Location", type: "text" },
  { value: "address", label: "Address", type: "text" },
  { value: "source", label: "Source", type: "text" },
  { value: "notes", label: "Notes (append)", type: "textarea" },
];

const NOTE_TYPES = [
  { value: "note", label: "Note" },
  { value: "call", label: "Call Log" },
  { value: "meeting", label: "Meeting Note" },
  { value: "email", label: "Email Note" },
  { value: "other", label: "Other" },
];

interface ClientType { key: string; label: string }
interface PipelineStage { id: string; name: string; client_type_key: string }
interface StaffMember { id: string; name: string; user_id?: string }
interface Tag { id: string; name: string; color: string }
interface CustomField { id: string; field_name: string; field_type: string; entity_type: string }

interface ActionConfigSidebarProps {
  action: FolderAction;
  onUpdate: (id: string, updates: Partial<FolderAction>) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  orgId: string | null;
}

export default function ActionConfigSidebar({ action, onUpdate, onDelete, onClose, orgId }: ActionConfigSidebarProps) {
  const meta = ACTION_META[action.actionType] || { label: action.actionType, icon: CheckSquare, color: "text-muted-foreground", bg: "bg-muted" };
  const Icon = meta.icon;

  // Shared lookups
  const [tags, setTags] = useState<Tag[]>([]);
  const [clientTypes, setClientTypes] = useState<ClientType[]>([]);
  const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [templates, setTemplates] = useState<{ id: string; name: string; subject: string | null }[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  // Email "create new template" state
  const [showCreateTemplate, setShowCreateTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [newTemplateSubject, setNewTemplateSubject] = useState("");
  const [newTemplateBody, setNewTemplateBody] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Tag picker search states
  const [tagSearch, setTagSearch] = useState("");
  const [removeTagSearch, setRemoveTagSearch] = useState("");

  // Refs
  const smsRef = useRef<HTMLTextAreaElement>(null);

  // Load shared org data
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    (async () => {
      const [tagsRes, ctRes, stagesRes, staffRes, cfRes] = await Promise.all([
        (supabase.from("tags") as any).select("id, name, color").eq("org_id", orgId).order("name"),
        (supabase.from("client_types") as any).select("key, label").eq("org_id", orgId).order("sort_order"),
        (supabase.from("pipeline_stages") as any).select("id, name, client_type_key").eq("org_id", orgId).order("sort_order"),
        (supabase.from("user_roles") as any)
          .select("user_id, role, profiles!inner(full_name, email)")
          .eq("org_id", orgId)
          .in("role", ["admin", "staff"]),
        (supabase.from("custom_fields") as any).select("id, field_name, field_type, entity_type").eq("org_id", orgId).eq("entity_type", "contact").order("field_name"),
      ]);
      if (cancelled) return;
      setTags(tagsRes.data || []);
      setClientTypes(ctRes.data || []);
      setPipelineStages(stagesRes.data || []);
      setStaffMembers(((staffRes.data as any[]) || []).map((r) => ({
        id: r.user_id,
        user_id: r.user_id,
        name: r.profiles?.full_name || r.profiles?.email || "Unknown",
      })));
      setCustomFields(cfRes.data || []);
    })();
    return () => { cancelled = true; };
  }, [orgId]);

  // Load email templates only when needed
  const loadTemplates = useCallback(() => {
    if (!orgId) return;
    setLoadingTemplates(true);
    (supabase.from("message_templates") as any)
      .select("id, name, subject")
      .eq("channel", "email")
      .eq("org_id", orgId)
      .order("name")
      .then(({ data }: any) => {
        setTemplates(data || []);
        setLoadingTemplates(false);
      });
  }, [orgId]);

  useEffect(() => {
    if ((action.actionType === "auto_email" || action.actionType === "email") && orgId) {
      loadTemplates();
    }
  }, [action.actionType, orgId, loadTemplates]);

  // ── Helpers ──
  const cfg = action.config || {};
  const setCfg = (patch: Record<string, any>) => onUpdate(action.id, { config: { ...cfg, ...patch } });

  const handleCreateTemplate = async () => {
    if (!newTemplateName.trim() || !orgId) return;
    setSavingTemplate(true);
    const { data, error } = await (supabase.from("message_templates" as any) as any).insert({
      name: newTemplateName.trim(),
      subject: newTemplateSubject.trim() || null,
      body: newTemplateBody || "",
      channel: "email",
      org_id: orgId,
    }).select("id, name, subject").single();
    setSavingTemplate(false);
    if (error) { toast.error("Failed to create template"); return; }
    toast.success("Template created");
    setShowCreateTemplate(false);
    setNewTemplateName(""); setNewTemplateSubject(""); setNewTemplateBody("");
    loadTemplates();
    if (data) setCfg({ templateId: data.id, templateName: data.name, subject: data.subject || "" });
  };

  const insertSmsToken = (token: string) => {
    const ta = smsRef.current;
    const current = cfg.message || "";
    if (!ta) { setCfg({ message: current + token }); return; }
    const start = ta.selectionStart, end = ta.selectionEnd;
    const newVal = current.slice(0, start) + token + current.slice(end);
    setCfg({ message: newVal });
    setTimeout(() => { ta.selectionStart = ta.selectionEnd = start + token.length; ta.focus(); }, 0);
  };

  const smsLength = (cfg.message || "").length;
  const smsSegments = smsLength <= 160 ? 1 : Math.ceil(smsLength / 153);

  // Custom contact date fields available for delay
  const contactDateFields = useMemo(() => customFields.filter(f => f.field_type === "date" || f.field_type === "datetime"), [customFields]);

  // System date fields on contacts
  const SYSTEM_DATE_FIELDS = [
    { value: "created_at", label: "Created Date" },
    { value: "updated_at", label: "Last Updated" },
  ];

  // Combined field list for Update Contact dropdown
  const allUpdatableFields = useMemo(() => [
    ...STANDARD_CONTACT_FIELDS,
    ...customFields.map(f => ({
      value: `cf:${f.id}`,
      label: f.field_name,
      type: (f.field_type === "textarea" ? "textarea" : f.field_type === "date" ? "date" : "text") as "text" | "textarea" | "date",
    })),
  ], [customFields]);

  // ── Render shared header ──
  return (
    <div className="w-[340px] border-l border-border bg-card overflow-y-auto shrink-0">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg ${meta.bg} flex items-center justify-center`}>
            <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
          </div>
          <span className="text-sm font-semibold">{meta.label}</span>
        </div>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted">
          <XIcon className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        {/* Action name */}
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Action Name</label>
          <Input value={action.name} onChange={(e) => onUpdate(action.id, { name: e.target.value })} className="h-9 text-sm" />
        </div>

        {/* ── DELAY ── */}
        {action.actionType === "delay" && (
          <DelayConfig
            cfg={cfg}
            setCfg={setCfg}
            delayDays={action.delayDays}
            setDelayDays={(d) => onUpdate(action.id, { delayDays: d })}
            contactDateFields={contactDateFields}
            systemDateFields={SYSTEM_DATE_FIELDS}
          />
        )}

        {/* For all other actions, show standard delay-from-last input */}
        {action.actionType !== "delay" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Delay from last action (days)</label>
            <Input
              type="number"
              min={0}
              value={action.delayDays === 0 ? "" : action.delayDays}
              onChange={(e) => {
                const raw = e.target.value;
                onUpdate(action.id, { delayDays: raw === "" ? 0 : parseInt(raw) || 0 });
              }}
              onBlur={(e) => { if (e.target.value === "") onUpdate(action.id, { delayDays: 0 }); }}
              className="h-9 text-sm"
              placeholder="0"
            />
            <p className="text-[10px] text-muted-foreground mt-1">0 = runs immediately after previous action</p>
          </div>
        )}

        {/* ── EMAIL ── */}
        {(action.actionType === "auto_email" || action.actionType === "email") && (
          <EmailConfig
            cfg={cfg}
            setCfg={setCfg}
            templates={templates}
            loadingTemplates={loadingTemplates}
            staffMembers={staffMembers}
            showCreateTemplate={showCreateTemplate}
            setShowCreateTemplate={setShowCreateTemplate}
            newTemplateName={newTemplateName} setNewTemplateName={setNewTemplateName}
            newTemplateSubject={newTemplateSubject} setNewTemplateSubject={setNewTemplateSubject}
            newTemplateBody={newTemplateBody} setNewTemplateBody={setNewTemplateBody}
            savingTemplate={savingTemplate}
            onCreateTemplate={handleCreateTemplate}
          />
        )}

        {/* ── SMS ── */}
        {(action.actionType === "auto_sms" || action.actionType === "sms") && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">Message</label>
              <span className={`text-[10px] font-mono ${smsLength > 160 ? "text-amber-600" : "text-muted-foreground"}`}>
                {smsLength}/160 · {smsSegments} segment{smsSegments !== 1 ? "s" : ""}
              </span>
            </div>
            <Textarea
              ref={smsRef as any}
              value={cfg.message || ""}
              onChange={(e) => setCfg({ message: e.target.value })}
              rows={4}
              placeholder="Write a message…"
            />
            <div>
              <p className="text-[10px] font-medium text-muted-foreground mb-1">Insert Token</p>
              <div className="flex flex-wrap gap-1">
                {EMAIL_TOKENS.map(t => (
                  <button key={t.token} type="button" onClick={() => insertSmsToken(t.token)}
                    className="px-2 py-0.5 text-[10px] font-medium rounded-md border border-border bg-muted/50 hover:bg-primary/10 hover:border-primary/30 hover:text-primary transition-colors">
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── PHONE CALL (creates a To-Do) ── */}
        {action.actionType === "phone" && (
          <TaskConfig cfg={cfg} setCfg={setCfg} staffMembers={staffMembers} kind="phone" />
        )}

        {/* ── TO-DO ── */}
        {action.actionType === "todo" && (
          <TaskConfig cfg={cfg} setCfg={setCfg} staffMembers={staffMembers} kind="todo" />
        )}

        {/* ── WEBHOOK ── */}
        {action.actionType === "webhook" && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Webhook URL</label>
              <Input value={cfg.url || ""} onChange={(e) => setCfg({ url: e.target.value })} placeholder="https://…" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Custom Headers (JSON, optional)</label>
              <Textarea value={cfg.headers || ""} onChange={(e) => setCfg({ headers: e.target.value })} rows={3}
                placeholder='{"X-Api-Key":"…"}' className="font-mono text-xs" />
            </div>
          </>
        )}

        {/* ── PUSH NOTIFICATION ── */}
        {action.actionType === "send_push" && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Title</label>
              <Input value={cfg.title || ""} onChange={(e) => setCfg({ title: e.target.value })} placeholder="Notification title…" maxLength={65} />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Body</label>
              <Textarea value={cfg.body || ""} onChange={(e) => setCfg({ body: e.target.value })} rows={3}
                placeholder="Notification body…" maxLength={240} />
            </div>
          </>
        )}

        {/* ── UPDATE CONTACT (multi-field with dynamic values) ── */}
        {action.actionType === "update_contact" && (
          <UpdateContactConfig cfg={cfg} setCfg={setCfg} fields={allUpdatableFields} />
        )}

        {/* ── ADD TAG ── */}
        {action.actionType === "add_tag" && (
          <TagPickerMulti
            label="Tags to Add"
            tags={tags}
            selectedIds={cfg.tagIds || (cfg.tagId ? [cfg.tagId] : [])}
            onChange={(ids) => setCfg({ tagIds: ids, tagId: undefined })}
            search={tagSearch}
            setSearch={setTagSearch}
          />
        )}

        {/* ── REMOVE TAG ── */}
        {action.actionType === "remove_tag" && (
          <TagPickerMulti
            label="Tags to Remove"
            tags={tags}
            selectedIds={cfg.tagIds || (cfg.tagId ? [cfg.tagId] : [])}
            onChange={(ids) => setCfg({ tagIds: ids, tagId: undefined })}
            search={removeTagSearch}
            setSearch={setRemoveTagSearch}
          />
        )}

        {/* ── CHANGE LEAD TYPE ── */}
        {action.actionType === "change_lead_type" && (
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">New Lead Type</label>
            <Select value={cfg.clientType || ""} onValueChange={(v) => setCfg({ clientType: v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select a lead type…" /></SelectTrigger>
              <SelectContent>
                {clientTypes.map(ct => <SelectItem key={ct.key} value={ct.key}>{ct.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {clientTypes.length === 0 && <p className="text-[10px] text-muted-foreground mt-1">No lead types defined. Add some in Settings.</p>}
          </div>
        )}

        {/* ── CHANGE PIPELINE STAGE ── */}
        {action.actionType === "change_pipeline_stage" && (
          <ChangePipelineConfig cfg={cfg} setCfg={setCfg} clientTypes={clientTypes} pipelineStages={pipelineStages} />
        )}

        {/* ── ASSIGN TEAM MEMBER ── */}
        {action.actionType === "assign_member" && (
          <AssignMemberConfig cfg={cfg} setCfg={setCfg} staffMembers={staffMembers} />
        )}

        {/* ── ADD NOTE ── */}
        {action.actionType === "add_note" && (
          <>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Note Type</label>
              <Select value={cfg.noteType || "note"} onValueChange={(v) => setCfg({ noteType: v })}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {NOTE_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Subject (optional)</label>
              <Input value={cfg.subject || ""} onChange={(e) => setCfg({ subject: e.target.value })} placeholder="Short subject…" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Description</label>
              <Textarea value={cfg.note || ""} onChange={(e) => setCfg({ note: e.target.value })} rows={4} placeholder="Note content…" />
            </div>
          </>
        )}

        {/* Delete */}
        <div className="pt-4 border-t border-border">
          <Button variant="destructive" size="sm" className="w-full" onClick={() => onDelete(action.id)}>
            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete Action
          </Button>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────
// SUB-COMPONENTS
// ──────────────────────────────────────────────

function DelayConfig({ cfg, setCfg, delayDays, setDelayDays, contactDateFields, systemDateFields }: {
  cfg: any;
  setCfg: (p: Record<string, any>) => void;
  delayDays: number;
  setDelayDays: (d: number) => void;
  contactDateFields: CustomField[];
  systemDateFields: { value: string; label: string }[];
}) {
  const mode = cfg.delayMode || "days"; // "days" | "specific_date" | "contact_date"
  const [calOpen, setCalOpen] = useState(false);

  return (
    <>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Wait Mode</label>
        <Select value={mode} onValueChange={(v) => setCfg({ delayMode: v })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="days">Wait a number of days</SelectItem>
            <SelectItem value="specific_date">Wait until a specific date</SelectItem>
            <SelectItem value="contact_date">Wait until a contact date field</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {mode === "days" && (
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Days to Wait</label>
          <Input
            type="number"
            min={0}
            value={delayDays === 0 ? "" : delayDays}
            onChange={(e) => {
              const raw = e.target.value;
              setDelayDays(raw === "" ? 0 : parseInt(raw) || 0);
            }}
            onBlur={(e) => { if (e.target.value === "") setDelayDays(0); }}
            className="h-9 text-sm"
            placeholder="0"
          />
          <p className="text-[10px] text-muted-foreground mt-1">0 = continue immediately</p>
        </div>
      )}

      {mode === "specific_date" && (
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Wait Until</label>
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-9", !cfg.specificDate && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {cfg.specificDate ? format(new Date(cfg.specificDate + "T00:00:00"), "MMM d, yyyy") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={cfg.specificDate ? new Date(cfg.specificDate + "T00:00:00") : undefined}
                onSelect={(d) => {
                  setCfg({ specificDate: d ? format(d, "yyyy-MM-dd") : null });
                  setCalOpen(false);
                }}
                initialFocus
                className="p-3 pointer-events-auto"
              />
            </PopoverContent>
          </Popover>
          <p className="text-[10px] text-muted-foreground mt-1">If the date is already past, the step is skipped.</p>
        </div>
      )}

      {mode === "contact_date" && (
        <>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Contact Date Field</label>
            <Select value={cfg.contactDateField || ""} onValueChange={(v) => setCfg({ contactDateField: v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Pick a date field…" /></SelectTrigger>
              <SelectContent>
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">System</div>
                {systemDateFields.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                {contactDateFields.length > 0 && (
                  <>
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-t mt-1">Custom</div>
                    {contactDateFields.map(f => <SelectItem key={f.id} value={`cf:${f.id}`}>{f.field_name}</SelectItem>)}
                  </>
                )}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Offset (days, optional)</label>
            <Input
              type="number"
              value={cfg.contactDateOffset ?? 0}
              onChange={(e) => setCfg({ contactDateOffset: parseInt(e.target.value) || 0 })}
              className="h-9 text-sm"
              placeholder="0"
            />
            <p className="text-[10px] text-muted-foreground mt-1">e.g. -3 = 3 days before, 7 = 7 days after. Past dates are skipped.</p>
          </div>
        </>
      )}
    </>
  );
}

function EmailConfig({ cfg, setCfg, templates, loadingTemplates, staffMembers, showCreateTemplate, setShowCreateTemplate, newTemplateName, setNewTemplateName, newTemplateSubject, setNewTemplateSubject, newTemplateBody, setNewTemplateBody, savingTemplate, onCreateTemplate }: any) {
  return (
    <>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-medium text-muted-foreground">Email Template</label>
          <button onClick={() => setShowCreateTemplate(!showCreateTemplate)}
            className="text-[10px] font-semibold text-primary hover:text-primary/80 flex items-center gap-0.5">
            <Plus className="w-3 h-3" />
            {showCreateTemplate ? "Cancel" : "New Template"}
          </button>
        </div>

        {showCreateTemplate ? (
          <div className="space-y-2 p-3 rounded-lg border border-primary/20 bg-primary/5">
            <Input value={newTemplateName} onChange={(e: any) => setNewTemplateName(e.target.value)} placeholder="Template name…" />
            <Input value={newTemplateSubject} onChange={(e: any) => setNewTemplateSubject(e.target.value)} placeholder="Subject line…" />
            <RichTextEditor content={newTemplateBody} onChange={setNewTemplateBody} placeholder="Email body…" tokens={EMAIL_TOKENS} compact />
            <Button size="sm" className="w-full" onClick={onCreateTemplate} disabled={!newTemplateName.trim() || savingTemplate}>
              {savingTemplate ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Save className="w-3.5 h-3.5 mr-1" />}
              Save Template
            </Button>
          </div>
        ) : loadingTemplates ? (
          <p className="text-xs text-muted-foreground">Loading templates…</p>
        ) : templates.length === 0 ? (
          <p className="text-xs text-muted-foreground">No templates yet — click "New Template" above to create one.</p>
        ) : (
          <Select value={cfg.templateId || ""} onValueChange={(v) => {
            const tpl = templates.find((t: any) => t.id === v);
            setCfg({ templateId: v, templateName: tpl?.name || "", subject: tpl?.subject || cfg.subject || "" });
          }}>
            <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select a template…" /></SelectTrigger>
            <SelectContent>
              {templates.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.name}{t.subject ? ` — ${t.subject}` : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Subject Override</label>
        <Input value={cfg.subject || ""} onChange={(e) => setCfg({ subject: e.target.value })} placeholder="Leave blank to use template subject…" />
      </div>

      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Preview Text</label>
        <Input value={cfg.previewText || ""} onChange={(e) => setCfg({ previewText: e.target.value })} placeholder="Inbox preview snippet…" />
        <p className="text-[10px] text-muted-foreground mt-1">Shown in the inbox preview, after the subject.</p>
      </div>

      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Send From</label>
        <Select value={cfg.senderMode || "main"} onValueChange={(v) => setCfg({ senderMode: v, senderUserId: v === "specific" ? cfg.senderUserId : undefined })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="main">Main User (org owner)</SelectItem>
            <SelectItem value="contact_owner">Contact Owner</SelectItem>
            <SelectItem value="specific">Specific Team Member…</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-[10px] text-muted-foreground mt-1">If Contact Owner is empty, falls back to Main User.</p>
        {cfg.senderMode === "specific" && (
          <div className="mt-2">
            <Select value={cfg.senderUserId || ""} onValueChange={(v) => setCfg({ senderUserId: v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Pick a team member…" /></SelectTrigger>
              <SelectContent>
                {staffMembers.map((s: StaffMember) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
    </>
  );
}

function TaskConfig({ cfg, setCfg, staffMembers, kind }: { cfg: any; setCfg: (p: any) => void; staffMembers: StaffMember[]; kind: "phone" | "todo" }) {
  const [calOpen, setCalOpen] = useState(false);
  const titlePlaceholder = kind === "phone" ? "Call task title…" : "Task title…";
  return (
    <>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Title</label>
        <Input value={cfg.title || ""} onChange={(e) => setCfg({ title: e.target.value })} placeholder={titlePlaceholder} />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Description</label>
        <Textarea value={cfg.description || ""} onChange={(e) => setCfg({ description: e.target.value })} rows={3} placeholder="What should be done…" />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Priority</label>
        <Select value={cfg.priority || "medium"} onValueChange={(v) => setCfg({ priority: v })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PRIORITIES.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Assign To</label>
        <Select value={cfg.assigneeMode || "main"} onValueChange={(v) => setCfg({ assigneeMode: v, assigneeUserId: v === "specific" ? cfg.assigneeUserId : undefined })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="main">Main User</SelectItem>
            <SelectItem value="contact_owner">Contact Owner</SelectItem>
            <SelectItem value="specific">Specific Team Member…</SelectItem>
          </SelectContent>
        </Select>
        {cfg.assigneeMode === "specific" && (
          <div className="mt-2">
            <Select value={cfg.assigneeUserId || ""} onValueChange={(v) => setCfg({ assigneeUserId: v })}>
              <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Pick a team member…" /></SelectTrigger>
              <SelectContent>
                {staffMembers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Due Date</label>
        <Select value={cfg.dueMode || "none"} onValueChange={(v) => setCfg({ dueMode: v })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No due date</SelectItem>
            <SelectItem value="days">Days from creation</SelectItem>
            <SelectItem value="specific">Specific date</SelectItem>
          </SelectContent>
        </Select>
        {cfg.dueMode === "days" && (
          <Input
            type="number"
            min={0}
            value={cfg.dueOffsetDays ?? 1}
            onChange={(e) => setCfg({ dueOffsetDays: parseInt(e.target.value) || 0 })}
            className="h-9 text-sm mt-2"
            placeholder="Days from now"
          />
        )}
        {cfg.dueMode === "specific" && (
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-9 mt-2", !cfg.dueDate && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {cfg.dueDate ? format(new Date(cfg.dueDate + "T00:00:00"), "MMM d, yyyy") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={cfg.dueDate ? new Date(cfg.dueDate + "T00:00:00") : undefined}
                onSelect={(d) => { setCfg({ dueDate: d ? format(d, "yyyy-MM-dd") : null }); setCalOpen(false); }}
                initialFocus className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
        )}
      </div>
      <p className="text-[10px] text-muted-foreground -mt-2">The enrolled contact will be linked as the associated contact.</p>
    </>
  );
}

function UpdateContactConfig({ cfg, setCfg, fields }: { cfg: any; setCfg: (p: any) => void; fields: { value: string; label: string; type: string }[] }) {
  const updates: Array<{ field: string; valueMode: "static" | "today" | "trigger" | "field"; value?: string; sourceField?: string }> =
    Array.isArray(cfg.updates) ? cfg.updates : (cfg.field ? [{ field: cfg.field, valueMode: "static", value: cfg.value || "" }] : []);

  const setUpdates = (next: any[]) => setCfg({ updates: next, field: undefined, value: undefined });

  const addRow = () => setUpdates([...updates, { field: "", valueMode: "static", value: "" }]);
  const removeRow = (idx: number) => setUpdates(updates.filter((_, i) => i !== idx));
  const patchRow = (idx: number, patch: any) => setUpdates(updates.map((u, i) => i === idx ? { ...u, ...patch } : u));

  return (
    <div className="space-y-3">
      {updates.length === 0 && (
        <p className="text-xs text-muted-foreground">No fields to update yet. Click below to add one.</p>
      )}
      {updates.map((u, idx) => {
        const fieldDef = fields.find(f => f.value === u.field);
        return (
          <div key={idx} className="rounded-lg border border-border bg-muted/30 p-2.5 space-y-2">
            <div className="flex items-start gap-2">
              <div className="flex-1 space-y-2">
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground mb-1 block">Field</label>
                  <Select value={u.field} onValueChange={(v) => patchRow(idx, { field: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select field…" /></SelectTrigger>
                    <SelectContent>
                      {fields.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-[10px] font-medium text-muted-foreground mb-1 block">Value Source</label>
                  <Select value={u.valueMode} onValueChange={(v) => patchRow(idx, { valueMode: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="static">Static value</SelectItem>
                      <SelectItem value="today">Today's date / current time</SelectItem>
                      <SelectItem value="trigger">From trigger event data</SelectItem>
                      <SelectItem value="field">From another contact field</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {u.valueMode === "static" && (
                  <Input value={u.value || ""} onChange={(e) => patchRow(idx, { value: e.target.value })}
                    placeholder={fieldDef?.type === "date" ? "YYYY-MM-DD" : "Value…"} className="h-8 text-xs" />
                )}
                {u.valueMode === "trigger" && (
                  <Input value={u.value || ""} onChange={(e) => patchRow(idx, { value: e.target.value })}
                    placeholder="Trigger payload key (e.g. amount, form.field_name)" className="h-8 text-xs font-mono" />
                )}
                {u.valueMode === "field" && (
                  <Select value={u.sourceField || ""} onValueChange={(v) => patchRow(idx, { sourceField: v })}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Source field…" /></SelectTrigger>
                    <SelectContent>
                      {fields.map(f => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <button onClick={() => removeRow(idx)} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
                <XIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
      <Button size="sm" variant="outline" className="w-full" onClick={addRow}>
        <Plus className="w-3.5 h-3.5 mr-1" /> Add Field Update
      </Button>
    </div>
  );
}

function TagPickerMulti({ label, tags, selectedIds, onChange, search, setSearch }: {
  label: string;
  tags: Tag[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  search: string;
  setSearch: (s: string) => void;
}) {
  const filtered = useMemo(() =>
    tags.filter(t => !search || t.name.toLowerCase().includes(search.toLowerCase())).slice(0, 50),
    [tags, search]
  );
  const toggle = (id: string) => {
    if (selectedIds.includes(id)) onChange(selectedIds.filter(x => x !== id));
    else onChange([...selectedIds, id]);
  };
  const selectedTags = tags.filter(t => selectedIds.includes(t.id));

  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>

      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2">
          {selectedTags.map(t => (
            <Badge key={t.id} variant="secondary" className="gap-1 pr-1" style={{ backgroundColor: `${t.color}20`, color: t.color, borderColor: `${t.color}40` }}>
              {t.name}
              <button onClick={() => toggle(t.id)} className="ml-0.5 hover:bg-background/40 rounded-sm">
                <XIcon className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-border">
        <div className="flex items-center gap-2 px-2 py-1.5 border-b border-border">
          <Search className="w-3.5 h-3.5 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tags…"
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
        </div>
        <div className="max-h-40 overflow-y-auto">
          {filtered.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">No tags found.</p>}
          {filtered.map(t => {
            const checked = selectedIds.includes(t.id);
            return (
              <button key={t.id} onClick={() => toggle(t.id)}
                className={cn("flex items-center gap-2 w-full px-3 py-1.5 text-xs hover:bg-muted/60 transition-colors text-left",
                  checked && "bg-primary/10")}>
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: t.color }} />
                <span className="flex-1">{t.name}</span>
                {checked && <CheckSquare className="w-3.5 h-3.5 text-primary" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ChangePipelineConfig({ cfg, setCfg, clientTypes, pipelineStages }: {
  cfg: any; setCfg: (p: any) => void;
  clientTypes: ClientType[];
  pipelineStages: PipelineStage[];
}) {
  const stagesForType = pipelineStages.filter(s => !cfg.clientType || s.client_type_key === cfg.clientType);
  const [calOpen, setCalOpen] = useState(false);

  return (
    <>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Lead Type</label>
        <Select value={cfg.clientType || ""} onValueChange={(v) => setCfg({ clientType: v, stageId: "" })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select a lead type…" /></SelectTrigger>
          <SelectContent>
            {clientTypes.map(ct => <SelectItem key={ct.key} value={ct.key}>{ct.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-[10px] text-muted-foreground mt-1">Contacts with a different lead type are skipped.</p>
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Pipeline Stage</label>
        <Select value={cfg.stageId || ""} onValueChange={(v) => setCfg({ stageId: v })} disabled={!cfg.clientType}>
          <SelectTrigger className={cn("h-9 text-sm", cfg.clientType && !cfg.stageId && "border-amber-500 focus:ring-amber-500")}>
            <SelectValue placeholder={cfg.clientType ? "Select a stage…" : "Pick a lead type first"} />
          </SelectTrigger>
          <SelectContent>
            {stagesForType.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {cfg.clientType && !cfg.stageId && (
          <p className="text-[10px] text-amber-600 mt-1 font-medium">Pick a stage — the action will be skipped without one.</p>
        )}
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Stage Date</label>
        <Select value={cfg.stageDateMode || "today"} onValueChange={(v) => setCfg({ stageDateMode: v })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="specific">Specific date</SelectItem>
          </SelectContent>
        </Select>
        {cfg.stageDateMode === "specific" && (
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-full justify-start text-left font-normal h-9 mt-2", !cfg.stageDate && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {cfg.stageDate ? format(new Date(cfg.stageDate + "T00:00:00"), "MMM d, yyyy") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar mode="single" selected={cfg.stageDate ? new Date(cfg.stageDate + "T00:00:00") : undefined}
                onSelect={(d) => { setCfg({ stageDate: d ? format(d, "yyyy-MM-dd") : null }); setCalOpen(false); }}
                initialFocus className="p-3 pointer-events-auto" />
            </PopoverContent>
          </Popover>
        )}
      </div>
    </>
  );
}

function AssignMemberConfig({ cfg, setCfg, staffMembers }: { cfg: any; setCfg: (p: any) => void; staffMembers: StaffMember[] }) {
  const mode = cfg.assignMode || "specific"; // "specific" | "round_robin"
  const pool: string[] = cfg.roundRobinPool || [];

  const togglePool = (uid: string) => {
    if (pool.includes(uid)) setCfg({ roundRobinPool: pool.filter(x => x !== uid) });
    else setCfg({ roundRobinPool: [...pool, uid] });
  };

  return (
    <>
      <div>
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Assignment Mode</label>
        <Select value={mode} onValueChange={(v) => setCfg({ assignMode: v })}>
          <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="specific">Assign a specific user</SelectItem>
            <SelectItem value="round_robin">Round-robin from a pool</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {mode === "specific" && (
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Team Member</label>
          <Select value={cfg.assigneeUserId || ""} onValueChange={(v) => setCfg({ assigneeUserId: v })}>
            <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Pick a team member…" /></SelectTrigger>
            <SelectContent>
              {staffMembers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {mode === "round_robin" && (
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Rotation Pool ({pool.length} selected)</label>
          <div className="rounded-lg border border-border max-h-44 overflow-y-auto">
            {staffMembers.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">No team members found.</p>}
            {staffMembers.map(s => {
              const checked = pool.includes(s.id);
              return (
                <button key={s.id} onClick={() => togglePool(s.id)}
                  className={cn("flex items-center gap-2 w-full px-3 py-1.5 text-xs hover:bg-muted/60 transition-colors text-left",
                    checked && "bg-primary/10")}>
                  <span className="flex-1">{s.name}</span>
                  {checked && <CheckSquare className="w-3.5 h-3.5 text-primary" />}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-muted-foreground mt-1">Contacts are assigned to pool members in rotation.</p>
        </div>
      )}
    </>
  );
}
