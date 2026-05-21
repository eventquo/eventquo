import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Pencil, Mail, Type, Palette, Copy, MoreHorizontal, Search, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Home } from "lucide-react";
import { toast } from "sonner";
import EmailBuilder from "./email-builder/EmailBuilder";
import PlainTextTemplateEditor from "./email-builder/PlainTextTemplateEditor";
import { useNavigate } from "react-router-dom";
import { EmailTemplateData } from "./email-builder/types";
import { renderToHtml } from "./email-builder/renderToHtml";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import PartnerPublishMenu from "@/components/partner/PartnerPublishMenu";

interface Template {
  id: string;
  name: string;
  subject: string | null;
  body: string;
  channel: string;
  builder_data: EmailTemplateData | null;
  category_id: string | null;
  created_at: string;
  updated_at: string;
  partner_id?: string | null;
  org_id?: string | null;
}

export interface TemplateCategory {
  id: string;
  name: string;
  color: string;
  sort_order: number;
}

export const EMAIL_TOKENS = [
  { token: "{{first_name}}", label: "First Name" },
  { token: "{{last_name}}", label: "Last Name" },
  { token: "{{email}}", label: "Email" },
  { token: "{{phone}}", label: "Phone" },
  { token: "{{company_name}}", label: "Company Name" },
  { token: "{{notes}}", label: "Notes" },
  { token: "{{today_date}}", label: "Today's Date" },
];

type EditorMode = null | "plain" | "branded";
type SortField = "name" | "subject" | "updated_at" | "category";
type SortDir = "asc" | "desc";

/* Tiny iframe thumbnail for branded templates */
const BrandedThumbnail = ({ template }: { template: Template }) => {
  const html = useMemo(() => {
    if (!template.builder_data) return "";
    return renderToHtml(template.builder_data);
  }, [template.builder_data]);

  if (!html) return null;

  const scale = 200 / 600;

  return (
    <div className="w-[200px] h-[200px] rounded-md overflow-hidden border border-border bg-muted/20 relative group">
      <iframe
        srcDoc={html}
        title={template.name}
        className="origin-top-left pointer-events-none"
        style={{ 
          width: 600,
          height: 600,
          transform: `scale(${scale})`,
          transformOrigin: "top left"
        }}
        sandbox="allow-same-origin"
        tabIndex={-1}
      />
      <div className="absolute inset-0 bg-transparent" />
    </div>
  );
};

const EmailTemplatesSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [categories, setCategories] = useState<TemplateCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [editorMode, setEditorMode] = useState<EditorMode>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [saving, setSaving] = useState(false);
  const [showTypeDialog, setShowTypeDialog] = useState(false);
  const [hasCaslCompliance, setHasCaslCompliance] = useState(true);

  // Plain text table controls
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const brandedTemplates = useMemo(() => templates.filter((t) => t.builder_data), [templates]);
  const plainTemplates = useMemo(() => templates.filter((t) => !t.builder_data), [templates]);

  // Filtered + sorted plain templates
  const filteredPlainTemplates = useMemo(() => {
    let list = [...plainTemplates];

    // Search
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.subject || "").toLowerCase().includes(q) ||
          (t.body || "").toLowerCase().includes(q)
      );
    }

    // Filter by category
    if (categoryFilter === "uncategorized") {
      list = list.filter((t) => !t.category_id);
    } else if (categoryFilter !== "all") {
      list = list.filter((t) => t.category_id === categoryFilter);
    }

    // Sort
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === "name") cmp = a.name.localeCompare(b.name);
      else if (sortField === "subject") cmp = (a.subject || "").localeCompare(b.subject || "");
      else if (sortField === "updated_at") cmp = new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime();
      else if (sortField === "category") {
        const catA = categories.find(c => c.id === a.category_id)?.name || "";
        const catB = categories.find(c => c.id === b.category_id)?.name || "";
        cmp = catA.localeCompare(catB);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [plainTemplates, searchQuery, sortField, sortDir, categoryFilter, categories]);

  const fetchTemplates = async () => {
    if (!orgId) return;
    // Org templates + partner-published templates visible via RLS.
    const { data } = await (supabase.from("message_templates" as any).select("*").or(`org_id.eq.${orgId},partner_id.not.is.null`).order("name") as any);
    setTemplates((data as Template[]) || []);
    setLoading(false);
  };

  const fetchCategories = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("template_categories" as any).select("*").eq("org_id", orgId).order("sort_order").order("name") as any);
    setCategories((data as TemplateCategory[]) || []);
  };

  useEffect(() => {
    if (orgId) {
      fetchTemplates();
      fetchCategories();
    }
  }, [orgId]);

  // Check CASL compliance (mailing address set)
  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      if (!roleData?.org_id) return;
      const { data: org } = await supabase
        .from("organizations")
        .select("mailing_address")
        .eq("id", roleData.org_id)
        .maybeSingle();
      setHasCaslCompliance(!!(org as any)?.mailing_address?.trim());
    })();
  }, [orgId]);

  const openCreate = () => {
    if (!hasCaslCompliance) {
      toast.error("Please add your mailing address in Settings → Company before creating email templates (required for CASL/CAN-SPAM compliance).");
      return;
    }
    setEditingId(null);
    setEditingTemplate(null);
    setShowTypeDialog(true);
  };

  const selectType = (type: EditorMode) => {
    setShowTypeDialog(false);
    setEditorMode(type);
  };

  const openEdit = (t: Template) => {
    setEditingId(t.id);
    setEditingTemplate(t);
    setEditorMode(t.builder_data ? "branded" : "plain");
  };

  const handleSave = async (data: { name: string; subject: string; body: string; builderData: EmailTemplateData | null; categoryId?: string | null; channel?: string }) => {
    setSaving(true);
    const channelValue = data.channel || "email";
    if (editingId) {
      const { error } = await (supabase.from("message_templates" as any) as any).update({
        name: data.name,
        subject: data.subject || null,
        body: data.body,
        builder_data: data.builderData,
        category_id: data.categoryId !== undefined ? data.categoryId : undefined,
        channel: channelValue,
      }).eq("id", editingId);
      if (error) { toast.error("Failed to update template"); setSaving(false); return; }
      toast.success("Template updated");
    } else {
      const { error } = await (supabase.from("message_templates" as any) as any).insert({
        name: data.name,
        subject: data.subject || null,
        body: data.body,
        builder_data: data.builderData,
        channel: channelValue,
        org_id: orgId,
        category_id: data.categoryId || null,
      });
      if (error) { toast.error("Failed to create template"); setSaving(false); return; }
      toast.success("Template created");
    }
    setSaving(false);
    setEditorMode(null);
    fetchTemplates();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this template?")) return;
    await (supabase.from("message_templates" as any) as any).delete().eq("id", id);
    toast.success("Template deleted");
    fetchTemplates();
  };

  const handleDuplicate = async (t: Template) => {
    const { error } = await (supabase.from("message_templates" as any) as any).insert({
      name: `${t.name} (Copy)`,
      subject: t.subject,
      body: t.body,
      builder_data: t.builder_data,
      channel: "email",
      org_id: orgId,
      category_id: t.category_id,
    });
    if (error) { toast.error("Failed to duplicate"); return; }
    toast.success("Template duplicated");
    fetchTemplates();
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 ml-1 text-muted-foreground/50" />;
    return sortDir === "asc"
      ? <ArrowUp className="w-3 h-3 ml-1 text-primary" />
      : <ArrowDown className="w-3 h-3 ml-1 text-primary" />;
  };

  const getCategoryBadge = (categoryId: string | null) => {
    if (!categoryId) return null;
    const cat = categories.find(c => c.id === categoryId);
    if (!cat) return null;
    return (
      <Badge
        variant="outline"
        className="text-[10px] px-1.5 py-0 font-medium border-current/20"
        style={{ color: cat.color, backgroundColor: `${cat.color}15` }}
      >
        {cat.name}
      </Badge>
    );
  };

  if (loading || orgLoading) return <p className="text-sm text-muted-foreground">Loading templates…</p>;

  if (editorMode === "branded") {
    return (
      <EmailBuilder
        initialData={editingTemplate?.builder_data || null}
        templateName={editingTemplate?.name || ""}
        templateSubject={editingTemplate?.subject || ""}
        onSave={handleSave}
        onClose={() => setEditorMode(null)}
        saving={saving}
      />
    );
  }

  if (editorMode === "plain") {
    return (
      <PlainTextTemplateEditor
        templateName={editingTemplate?.name || ""}
        templateSubject={editingTemplate?.subject || ""}
        templateBody={editingTemplate?.body || ""}
        templateCategoryId={editingTemplate?.category_id || null}
        templateChannel={editingTemplate?.channel || "email"}
        categories={categories}
        orgId={orgId || ""}
        onCategoryCreated={fetchCategories}
        onSave={handleSave}
        onClose={() => setEditorMode(null)}
        saving={saving}
      />
    );
  }

  const ActionMenu = ({ t }: { t: Template }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem onClick={() => openEdit(t)} className="gap-2 text-sm">
          <Pencil className="w-3.5 h-3.5" /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleDuplicate(t)} className="gap-2 text-sm">
          <Copy className="w-3.5 h-3.5" /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleDelete(t.id)} className="gap-2 text-sm text-destructive focus:text-destructive">
          <Trash2 className="w-3.5 h-3.5" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div>
      {/* CASL compliance banner */}
      {!hasCaslCompliance && (
        <div className="flex items-center gap-3 rounded-xl border border-orange-400/30 bg-orange-50 dark:bg-orange-950/20 p-4 text-sm mb-6">
          <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-orange-700 dark:text-orange-400">CASL / CAN-SPAM Compliance Required</p>
            <p className="text-muted-foreground text-xs mt-0.5">
              Before sending marketing emails, you must add your company's mailing address. This is legally required and will appear in your email footers.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => navigate("/admin/settings")}
          >
            <Home className="w-3.5 h-3.5" /> Add Address
          </Button>
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-serif font-semibold text-foreground">Email Templates</h2>
          <p className="text-sm text-muted-foreground">Build branded email templates or create plain text emails.</p>
        </div>
        <Button size="sm" onClick={openCreate} className="gap-2">
          <Plus className="w-4 h-4" /> New Template
        </Button>
      </div>

      {templates.length === 0 ? (
        <div className="border border-dashed border-border rounded-sm p-8 text-center mt-4">
          <Mail className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No email templates yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="space-y-10">
          {/* ── Branded Templates ── */}
          {brandedTemplates.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Palette className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">Branded Templates</h3>
                <span className="text-xs text-muted-foreground">({brandedTemplates.length})</span>
              </div>
              <div className="flex flex-wrap gap-4">
                {brandedTemplates.map((t) => (
                  <div
                    key={t.id}
                    className="group rounded-lg border border-border bg-background overflow-hidden hover:shadow-md transition-shadow cursor-pointer"
                    onClick={() => openEdit(t)}
                  >
                    <BrandedThumbnail template={t} />
                    <div className="p-3 border-t border-border w-[200px]">
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground truncate">{t.name}</p>
                          {t.subject && (
                            <p className="text-[11px] text-muted-foreground truncate mt-0.5">{t.subject}</p>
                          )}
                          <div className="flex items-center gap-1.5 mt-1">
                            {getCategoryBadge(t.category_id)}
                            <p className="text-[10px] text-muted-foreground">{formatDate(t.updated_at)}</p>
                          </div>
                        </div>
                        <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-0.5">
                          <PartnerPublishMenu
                            table="message_templates"
                            rowId={t.id}
                            partnerId={t.partner_id}
                            visibleToAll={(t as any).visible_to_all}
                            onChanged={fetchTemplates}
                          />
                          <ActionMenu t={t} />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Plain Text Templates ── */}
          {plainTemplates.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Type className="w-4 h-4 text-muted-foreground" />
                  <h3 className="text-sm font-semibold text-foreground">Plain Text Templates</h3>
                  <span className="text-xs text-muted-foreground">({filteredPlainTemplates.length} of {plainTemplates.length})</span>
                </div>
              </div>

              {/* Search + Filter bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mb-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search templates…"
                    className="pl-8 h-8 text-sm"
                  />
                </div>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-[180px] h-8 text-xs">
                    <SelectValue placeholder="Filter by category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    <SelectItem value="uncategorized">Uncategorized</SelectItem>
                    {categories.map(cat => (
                      <SelectItem key={cat.id} value={cat.id}>
                        <span className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                          {cat.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-lg border border-border overflow-hidden bg-card">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30 border-b border-border">
                      <TableHead
                        className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors pl-6"
                        onClick={() => toggleSort("name")}
                      >
                        <span className="inline-flex items-center">Name <SortIcon field="name" /></span>
                      </TableHead>
                      <TableHead
                        className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors"
                        onClick={() => toggleSort("category")}
                      >
                        <span className="inline-flex items-center">Category <SortIcon field="category" /></span>
                      </TableHead>
                      <TableHead
                        className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground cursor-pointer select-none hover:text-foreground transition-colors"
                        onClick={() => toggleSort("subject")}
                      >
                        <span className="inline-flex items-center">Subject <SortIcon field="subject" /></span>
                      </TableHead>
                      <TableHead
                        className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground w-32 cursor-pointer select-none hover:text-foreground transition-colors"
                        onClick={() => toggleSort("updated_at")}
                      >
                        <span className="inline-flex items-center">Updated <SortIcon field="updated_at" /></span>
                      </TableHead>
                      <TableHead className="w-12" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPlainTemplates.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-sm text-muted-foreground py-8">
                          No templates match your filters.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPlainTemplates.map((t) => (
                        <TableRow
                          key={t.id}
                          className="cursor-pointer hover:bg-muted/30 border-b border-border/50 last:border-b-0"
                          onClick={() => openEdit(t)}
                        >
                          <TableCell className="pl-6 py-4">
                            <div className="flex items-center gap-2.5">
                              <span className="w-2 h-2 rounded-full bg-primary/40 shrink-0" />
                              <span className="font-medium text-sm text-primary">{t.name}</span>
                            </div>
                          </TableCell>
                          <TableCell className="py-4">{getCategoryBadge(t.category_id) || <span className="text-sm text-muted-foreground">—</span>}</TableCell>
                          <TableCell className="text-sm text-muted-foreground py-4">{t.subject || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground py-4">{formatDate(t.updated_at)}</TableCell>
                          <TableCell className="py-4" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-0.5">
                              <PartnerPublishMenu
                                table="message_templates"
                                rowId={t.id}
                                partnerId={t.partner_id}
                                visibleToAll={(t as any).visible_to_all}
                                onChanged={fetchTemplates}
                              />
                              <button
                                onClick={() => handleDelete(t.id)}
                                className="p-1.5 rounded-md text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Template type selection dialog */}
      <Dialog open={showTypeDialog} onOpenChange={setShowTypeDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Choose Template Type</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <button
              onClick={() => selectType("plain")}
              className="group flex flex-col items-center gap-3 p-6 rounded-lg border-2 border-border hover:border-primary/50 hover:bg-primary/5 transition-all text-center"
            >
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                <Type className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
              <div>
                <p className="font-medium text-sm text-foreground">Plain Text</p>
                <p className="text-xs text-muted-foreground mt-1">Rich text editor for simple, clean emails</p>
              </div>
            </button>
            <button
              onClick={() => selectType("branded")}
              className="group flex flex-col items-center gap-3 p-6 rounded-lg border-2 border-border hover:border-primary/50 hover:bg-primary/5 transition-all text-center"
            >
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                <Palette className="w-6 h-6 text-muted-foreground group-hover:text-primary transition-colors" />
              </div>
              <div>
                <p className="font-medium text-sm text-foreground">Branded Email</p>
                <p className="text-xs text-muted-foreground mt-1">Drag-and-drop builder with full design control</p>
              </div>
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EmailTemplatesSettings;
