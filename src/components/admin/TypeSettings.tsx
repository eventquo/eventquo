import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Pencil, Trash2, Palette, Users, Calendar, Package, Mail } from "lucide-react";
import { toast } from "sonner";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { icons } from "lucide-react";

interface TypeRow {
  id: string;
  key?: string;
  name?: string;
  label?: string;
  icon?: string;
  color: string;
  sort_order: number;
}

const PRESET_COLORS = [
  "#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6",
  "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899",
  "#c9a96e", "#6b7280",
];

const DEFAULT_CLIENT_TYPES = [
  { key: "lead", label: "Lead", color: "#3b82f6" },
  { key: "booked", label: "Booked", color: "#22c55e" },
  { key: "current", label: "Current", color: "#8b5cf6" },
  { key: "past", label: "Past", color: "#6b7280" },
];

const ICON_OPTIONS = [
  "calendar", "heart", "party-popper", "cake", "music", "camera", "mic", "sparkles",
  "gem", "wine", "gift", "star", "crown", "flower-2", "palette", "tent",
  "building-2", "trees", "mountain", "umbrella", "wand-2", "glasses",
  "package", "utensils", "car", "plane", "hotel", "scissors", "video", "printer",
  "shirt", "headphones", "lamp", "armchair", "store", "truck",
  "hand-heart", "map-pin",
];

const LucideIcon = ({ name, ...props }: { name: string; className?: string; style?: React.CSSProperties }) => {
  const pascalName = name
    .split("-")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join("");
  const IconComponent = (icons as any)[pascalName];
  if (!IconComponent) return <Package {...props} />;
  return <IconComponent {...props} />;
};

const TypeSettings = () => {
  const { orgId, loading: orgLoading } = useOrgId();
  const [eventTypes, setEventTypes] = useState<TypeRow[]>([]);
  const [clientTypes, setClientTypes] = useState<TypeRow[]>([]);
  const [vendorCategories, setVendorCategories] = useState<TypeRow[]>([]);
  const [templateCategories, setTemplateCategories] = useState<TypeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TypeRow | null>(null);
  const [formMode, setFormMode] = useState<"event" | "client" | "vendor" | "template">("event");
  const [form, setForm] = useState({ name: "", key: "", color: "#3b82f6", icon: "package" });
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("client");

  const fetchTypes = async () => {
    if (!orgId) return;
    setLoading(true);
    const [{ data: eventData }, { data: clientData }, { data: vendorData }, { data: templateData }] = await Promise.all([
      (supabase.from("event_types" as any).select("*").eq("org_id", orgId).order("sort_order").order("name") as any),
      (supabase.from("client_types" as any).select("*").eq("org_id", orgId).order("sort_order").order("label") as any),
      (supabase.from("vendor_categories" as any).select("*").eq("org_id", orgId).order("sort_order").order("name") as any),
      (supabase.from("template_categories" as any).select("*").eq("org_id", orgId).order("sort_order").order("name") as any),
    ]);
    setEventTypes((eventData as TypeRow[]) || []);
    setClientTypes((clientData as TypeRow[]) || []);
    setVendorCategories((vendorData as TypeRow[]) || []);
    setTemplateCategories((templateData as TypeRow[]) || []);
    setLoading(false);
  };

  useEffect(() => { if (orgId) fetchTypes(); }, [orgId]);

  const seedDefaultClientTypes = async () => {
    if (!orgId) return;
    setSaving(true);
    for (let i = 0; i < DEFAULT_CLIENT_TYPES.length; i++) {
      const t = DEFAULT_CLIENT_TYPES[i];
      await (supabase.from("client_types" as any).insert({ key: t.key, label: t.label, color: t.color, sort_order: i, org_id: orgId } as any) as any);
    }
    setSaving(false);
    toast.success("Default contact statuses created");
    fetchTypes();
  };

  const openAdd = (mode: "event" | "client" | "vendor" | "template") => {
    setEditing(null);
    setFormMode(mode);
    setForm({ name: "", key: "", color: "#3b82f6", icon: "package" });
    setShowForm(true);
  };

  const openEdit = (t: TypeRow, mode: "event" | "client" | "vendor" | "template") => {
    setEditing(t);
    setFormMode(mode);
    setForm({
      name: mode === "event" ? (t.name || "") : mode === "vendor" ? (t.name || "") : mode === "template" ? (t.name || "") : (t.label || ""),
      key: t.key || "",
      color: t.color,
      icon: t.icon || "package",
    });
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !orgId) return;
    setSaving(true);

    if (formMode === "event") {
      if (editing) {
        await (supabase.from("event_types" as any).update({ name: form.name.trim(), color: form.color, icon: form.icon } as any).eq("id", editing.id) as any);
        toast.success("Event type updated");
      } else {
        await (supabase.from("event_types" as any).insert({ name: form.name.trim(), color: form.color, icon: form.icon, sort_order: eventTypes.length, org_id: orgId } as any) as any);
        toast.success("Event type created");
      }
    } else if (formMode === "vendor") {
      if (editing) {
        await (supabase.from("vendor_categories" as any).update({ name: form.name.trim(), color: form.color, icon: form.icon } as any).eq("id", editing.id) as any);
        toast.success("Company category updated");
      } else {
        await (supabase.from("vendor_categories" as any).insert({ name: form.name.trim(), color: form.color, icon: form.icon, sort_order: vendorCategories.length, org_id: orgId } as any) as any);
        toast.success("Company category created");
      }
    } else if (formMode === "template") {
      if (editing) {
        await (supabase.from("template_categories" as any).update({ name: form.name.trim(), color: form.color } as any).eq("id", editing.id) as any);
        toast.success("Template category updated");
      } else {
        await (supabase.from("template_categories" as any).insert({ name: form.name.trim(), color: form.color, sort_order: templateCategories.length, org_id: orgId } as any) as any);
        toast.success("Template category created");
      }
    } else {
      const key = form.key.trim() || form.name.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
      if (editing) {
        await (supabase.from("client_types" as any).update({ label: form.name.trim(), color: form.color } as any).eq("id", editing.id) as any);
        toast.success("Contact status updated");
      } else {
        const { error } = await (supabase.from("client_types" as any).insert({ key, label: form.name.trim(), color: form.color, sort_order: clientTypes.length, org_id: orgId } as any) as any);
        if (error?.code === "23505") {
          toast.error("A status with this key already exists");
          setSaving(false);
          return;
        }
        toast.success("Contact status created");
      }
    }

    setSaving(false);
    setShowForm(false);
    fetchTypes();
  };

  const handleDelete = async (id: string, mode: "event" | "client" | "vendor" | "template") => {
    const msg = mode === "event"
      ? "Delete this event type? Events using it will become uncategorized."
      : mode === "vendor"
      ? "Delete this company category? Companies using it will become uncategorized."
      : mode === "template"
      ? "Delete this template category? Templates using it will become uncategorized."
      : "Delete this contact status? Contacts using it will keep their current status text.";
    if (!window.confirm(msg)) return;

    if (mode === "event") {
      await (supabase.from("event_types" as any).delete().eq("id", id) as any);
    } else if (mode === "vendor") {
      await (supabase.from("vendor_categories" as any).delete().eq("id", id) as any);
    } else if (mode === "template") {
      await (supabase.from("template_categories" as any).delete().eq("id", id) as any);
    } else {
      await (supabase.from("client_types" as any).delete().eq("id", id) as any);
    }
    toast.success("Deleted");
    fetchTypes();
  };

  const renderTypeList = (types: TypeRow[], mode: "event" | "client" | "vendor" | "template", emptyIcon: React.ReactNode, emptyText: string) => {
    if (types.length === 0) {
      return (
        <div className="border border-dashed border-border rounded-lg p-8 text-center">
          {emptyIcon}
          <p className="text-sm text-muted-foreground">{emptyText}</p>
          {mode === "client" && (
            <Button onClick={seedDefaultClientTypes} variant="outline" size="sm" className="mt-3" disabled={saving}>
              {saving ? "Creating…" : "Create Default Statuses"}
            </Button>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {types.map((t) => (
          <div key={t.id} className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
            <div className="flex items-center gap-3">
              {(mode === "vendor" || mode === "event") ? (
                <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ backgroundColor: `${t.color}20`, color: t.color }}>
                  <LucideIcon name={t.icon || (mode === "vendor" ? "package" : "calendar")} className="w-4 h-4" />
                </span>
              ) : (
                <span className="w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: t.color }} />
              )}
              <div>
                <span className="text-sm font-medium text-foreground">{mode === "event" || mode === "vendor" || mode === "template" ? t.name : t.label}</span>
                {mode === "client" && t.key && (
                  <span className="text-[10px] text-muted-foreground ml-2 font-mono bg-muted px-1.5 py-0.5 rounded">{t.key}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => openEdit(t, mode)}>
                <Pencil className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => handleDelete(t.id, mode)} className="text-muted-foreground hover:text-destructive">
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-lg font-serif font-medium text-foreground">Types & Statuses</h2>
        <p className="text-sm text-muted-foreground">Customize categories for your events, contacts, companies, and email templates.</p>
      </div>

      {loading || orgLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-4">
            <TabsTrigger value="client" className="gap-1.5">
              <Users className="w-3.5 h-3.5" /> Contact Statuses
            </TabsTrigger>
            <TabsTrigger value="event" className="gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Event Types
            </TabsTrigger>
            <TabsTrigger value="vendor" className="gap-1.5">
              <Package className="w-3.5 h-3.5" /> Company Categories
            </TabsTrigger>
            <TabsTrigger value="template" className="gap-1.5">
              <Mail className="w-3.5 h-3.5" /> Template Categories
            </TabsTrigger>
          </TabsList>

          <TabsContent value="client">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-medium text-foreground">Contact Statuses</h3>
                <p className="text-xs text-muted-foreground">Pipeline stages for your leads and clients (e.g., Lead, Booked, Past).</p>
              </div>
              <Button onClick={() => openAdd("client")} size="sm"><Plus className="w-4 h-4 mr-1.5" /> Add Status</Button>
            </div>
            {renderTypeList(
              clientTypes,
              "client",
              <Users className="w-8 h-8 text-muted-foreground mx-auto mb-2" />,
              "No contact statuses yet. Create your pipeline stages."
            )}
          </TabsContent>

          <TabsContent value="event">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-medium text-foreground">Event Types</h3>
                <p className="text-xs text-muted-foreground">Categories with colors for your calendar view.</p>
              </div>
              <Button onClick={() => openAdd("event")} size="sm"><Plus className="w-4 h-4 mr-1.5" /> Add Type</Button>
            </div>
            {renderTypeList(
              eventTypes,
              "event",
              <Palette className="w-8 h-8 text-muted-foreground mx-auto mb-2" />,
              "No event types yet. Create one to categorize your events."
            )}
          </TabsContent>

          <TabsContent value="vendor">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-medium text-foreground">Company Categories</h3>
                <p className="text-xs text-muted-foreground">Categories with icons for your company list (e.g., Florist, Photographer, DJ).</p>
              </div>
              <Button onClick={() => openAdd("vendor")} size="sm"><Plus className="w-4 h-4 mr-1.5" /> Add Category</Button>
            </div>
            {renderTypeList(
              vendorCategories,
              "vendor",
              <Package className="w-8 h-8 text-muted-foreground mx-auto mb-2" />,
              "No company categories yet. Create one to categorize your companies."
            )}
          </TabsContent>

          <TabsContent value="template">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-medium text-foreground">Template Categories</h3>
                <p className="text-xs text-muted-foreground">Organize your email templates by category (e.g., Follow-up, Welcome, Promotional).</p>
              </div>
              <Button onClick={() => openAdd("template")} size="sm"><Plus className="w-4 h-4 mr-1.5" /> Add Category</Button>
            </div>
            {renderTypeList(
              templateCategories,
              "template",
              <Mail className="w-8 h-8 text-muted-foreground mx-auto mb-2" />,
              "No template categories yet. Create one to organize your email templates."
            )}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing
                ? (formMode === "event" ? "Edit Event Type" : formMode === "vendor" ? "Edit Company Category" : formMode === "template" ? "Edit Template Category" : "Edit Contact Status")
                : (formMode === "event" ? "New Event Type" : formMode === "vendor" ? "New Company Category" : formMode === "template" ? "New Template Category" : "New Contact Status")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">
                {formMode === "event" || formMode === "vendor" || formMode === "template" ? "Name" : "Label"}
              </label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={formMode === "event" ? "e.g. Wedding, Corporate, Social" : formMode === "vendor" ? "e.g. Florist, Photographer, DJ" : formMode === "template" ? "e.g. Follow-up, Welcome, Promotional" : "e.g. Lead, Booked, Current, Past"}
              />
            </div>

            {(formMode === "vendor" || formMode === "event") && (
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">Icon</label>
                <div className="grid grid-cols-9 gap-1.5 max-h-[160px] overflow-y-auto p-1">
                  {ICON_OPTIONS.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setForm({ ...form, icon: iconName })}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all border ${
                        form.icon === iconName
                          ? "border-primary bg-primary/10 text-primary scale-110"
                          : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <LucideIcon name={iconName} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Color</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setForm({ ...form, color: c })}
                    className="w-8 h-8 rounded-full border-2 transition-all"
                    style={{
                      backgroundColor: c,
                      borderColor: form.color === c ? "hsl(var(--foreground))" : "transparent",
                      transform: form.color === c ? "scale(1.15)" : "scale(1)",
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-xs text-muted-foreground">Custom:</span>
                <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className="w-8 h-8 rounded cursor-pointer border-0" />
                <Input
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  className="w-24 h-8 text-xs font-mono"
                  placeholder="#hex"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving || !form.name.trim()}>
                {saving ? "Saving…" : editing ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TypeSettings;
