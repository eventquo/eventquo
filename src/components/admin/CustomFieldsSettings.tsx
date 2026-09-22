import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Plus, Pencil, Trash2, GripVertical, X, Loader2, Users, ShoppingBag, Calendar, Eye } from "lucide-react";
import { toast } from "sonner";
import type { VisibilityRule } from "@/hooks/useCustomFields";

interface CustomField {
  id: string;
  entity_type: string;
  field_name: string;
  field_type: string;
  field_options: string[];
  is_required: boolean;
  sort_order: number;
  visibility_rule: VisibilityRule;
  field_group: string | null;
  field_width: "full" | "half" | "quarter";
}

const FIELD_TYPES = [
  { value: "text", label: "Short Text" },
  { value: "textarea", label: "Long Text" },
  { value: "number", label: "Number" },
  { value: "currency", label: "Currency" },
  { value: "date", label: "Date" },
  { value: "datetime", label: "Date & Time" },
  { value: "select", label: "Dropdown (Single)" },
  { value: "multiselect", label: "Multi Select" },
];

const ENTITY_TABS = [
  { value: "contact", label: "Contacts", icon: Users },
  { value: "vendor", label: "Companies", icon: ShoppingBag },
  { value: "event", label: "Events", icon: Calendar },
];

const CustomFieldsSettings = () => {
  const { orgId } = useOrgId();
  const [fields, setFields] = useState<CustomField[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("contact");
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<CustomField | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [fieldName, setFieldName] = useState("");
  const [fieldType, setFieldType] = useState("text");
  const [isRequired, setIsRequired] = useState(false);
  const [options, setOptions] = useState<string[]>([""]);
  const [visibilityMode, setVisibilityMode] = useState<"always" | "type_match">("always");
  const [visibilityTypes, setVisibilityTypes] = useState<string[]>([]);
  const [fieldGroup, setFieldGroup] = useState("");
  const [fieldWidth, setFieldWidth] = useState<"full" | "half" | "quarter">("full");

  // Classification options per entity type
  const [classificationOptions, setClassificationOptions] = useState<{ value: string; label: string }[]>([]);

  const fetchFields = async () => {
    if (!orgId) return;
    const { data } = await (supabase.from("custom_fields") as any)
      .select("*")
      .eq("org_id", orgId)
      .order("sort_order");
    setFields(
      (data || []).map((f: any) => ({
        ...f,
        field_options: Array.isArray(f.field_options) ? f.field_options : [],
        visibility_rule: f.visibility_rule && typeof f.visibility_rule === "object" ? f.visibility_rule : { mode: "always" },
        field_group: f.field_group || null,
        field_width: f.field_width || "full",
      }))
    );
    setLoading(false);
  };

  const fetchClassifications = async (entityType: string) => {
    if (!orgId) return;
    if (entityType === "contact") {
      const { data } = await (supabase.from("client_types") as any)
        .select("key, label")
        .eq("org_id", orgId)
        .order("sort_order");
      if (data && data.length > 0) {
        setClassificationOptions(data.map((t: any) => ({ value: t.key, label: t.label })));
      } else {
        setClassificationOptions([
          { value: "lead", label: "Lead" },
          { value: "booked", label: "Booked" },
          { value: "current", label: "Current Contact" },
          { value: "past", label: "Past Contact" },
        ]);
      }
    } else if (entityType === "vendor") {
      const { data } = await (supabase.from("vendor_categories") as any)
        .select("id, name")
        .eq("org_id", orgId)
        .order("sort_order");
      setClassificationOptions((data || []).map((c: any) => ({ value: c.id, label: c.name })));
    } else if (entityType === "event") {
      const { data } = await (supabase.from("event_types") as any)
        .select("id, name")
        .eq("org_id", orgId)
        .order("sort_order");
      setClassificationOptions((data || []).map((t: any) => ({ value: t.id, label: t.name })));
    }
  };

  useEffect(() => {
    fetchFields();
  }, [orgId]);

  useEffect(() => {
    fetchClassifications(activeTab);
  }, [activeTab, orgId]);

  const openAdd = () => {
    setEditing(null);
    setFieldName("");
    setFieldType("text");
    setIsRequired(false);
    setOptions([""]);
    setVisibilityMode("always");
    setVisibilityTypes([]);
    setFieldGroup("");
    setFieldWidth("full");
    setShowDialog(true);
  };

  const openEdit = (field: CustomField) => {
    setEditing(field);
    setFieldName(field.field_name);
    setFieldType(field.field_type);
    setIsRequired(field.is_required);
    setOptions(field.field_options.length > 0 ? field.field_options : [""]);
    setVisibilityMode(field.visibility_rule?.mode || "always");
    setVisibilityTypes(field.visibility_rule?.types || []);
    setFieldGroup(field.field_group || "");
    setFieldWidth(field.field_width || "full");
    setShowDialog(true);
  };

  const handleSave = async () => {
    if (!fieldName.trim() || !fieldGroup.trim() || !orgId) {
      if (!fieldGroup.trim()) toast.error("Group name is required");
      return;
    }
    setSaving(true);

    const cleanOptions = (fieldType === "select" || fieldType === "multiselect")
      ? options.filter((o) => o.trim() !== "")
      : [];

    const visibilityRule: VisibilityRule = visibilityMode === "always"
      ? { mode: "always" }
      : { mode: "type_match", types: visibilityTypes };

    const tabFields = fields.filter((f) => f.entity_type === activeTab);

    if (editing) {
      const { error } = await (supabase.from("custom_fields") as any)
        .update({
          field_name: fieldName.trim(),
          field_type: fieldType,
          is_required: isRequired,
          field_options: cleanOptions,
          visibility_rule: visibilityRule,
          field_group: fieldGroup.trim(),
          field_width: fieldWidth,
        })
        .eq("id", editing.id);
      if (error) toast.error("Failed to update field");
      else toast.success("Field updated");
    } else {
      const { error } = await (supabase.from("custom_fields") as any).insert({
        org_id: orgId,
        entity_type: activeTab,
        field_name: fieldName.trim(),
        field_type: fieldType,
        is_required: isRequired,
        field_options: cleanOptions,
        sort_order: tabFields.length,
        visibility_rule: visibilityRule,
        field_group: fieldGroup.trim(),
        field_width: fieldWidth,
      });
      if (error) toast.error("Failed to create field");
      else toast.success("Field created");
    }

    setSaving(false);
    setShowDialog(false);
    fetchFields();
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this custom field? All data stored in it will be lost.")) return;
    await (supabase.from("custom_field_values") as any).delete().eq("custom_field_id", id);
    await (supabase.from("custom_fields") as any).delete().eq("id", id);
    toast.success("Field deleted");
    fetchFields();
  };

  const typeLabel = (type: string) =>
    FIELD_TYPES.find((t) => t.value === type)?.label || type;

  const showOptions = fieldType === "select" || fieldType === "multiselect";

  const getVisibilityLabel = (rule: VisibilityRule) => {
    if (!rule || rule.mode === "always") return null;
    if (rule.types && rule.types.length > 0) {
      const labels = rule.types.map((t) => {
        const match = classificationOptions.find((o) => o.value === t);
        return match?.label || t;
      });
      return labels.join(", ");
    }
    return "No types selected";
  };

  const entityTypeLabel = activeTab === "contact" ? "contact type" : activeTab === "vendor" ? "company category" : "event type";

  return (
    <div>
      <h2 className="text-xl font-semibold mb-1">Custom Fields</h2>
      <p className="text-sm text-muted-foreground mb-6">
        Define custom data fields that appear on Contact, Company, and Event detail pages.
      </p>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4">
          {ENTITY_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="gap-1.5">
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {ENTITY_TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value}>
            <div className="flex items-center justify-between mb-4">
              <p className="text-sm text-muted-foreground">
                {fields.filter((f) => f.entity_type === tab.value).length} field
                {fields.filter((f) => f.entity_type === tab.value).length !== 1 ? "s" : ""}
              </p>
              <Button size="sm" onClick={openAdd} className="gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </Button>
            </div>

            {loading ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : fields.filter((f) => f.entity_type === tab.value).length === 0 ? (
              <div className="rounded-xl border border-dashed bg-muted/30 py-12 text-center">
                <p className="text-sm text-muted-foreground">No custom fields yet for {tab.label.toLowerCase()}.</p>
                <Button variant="outline" size="sm" className="mt-3 gap-1.5" onClick={openAdd}>
                  <Plus className="w-3.5 h-3.5" />
                  Create First Field
                </Button>
              </div>
            ) : (
              <div className="rounded-lg border border-border bg-card divide-y divide-border">
                {fields
                  .filter((f) => f.entity_type === tab.value)
                  .map((field) => {
                    const visLabel = getVisibilityLabel(field.visibility_rule);
                    return (
                      <div
                        key={field.id}
                        className="flex items-center gap-3 px-4 py-3 hover:bg-accent/30 transition-colors"
                      >
                        <GripVertical className="w-4 h-4 text-muted-foreground/40 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{field.field_name}</p>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <Badge variant="secondary" className="text-[10px]">
                              {typeLabel(field.field_type)}
                            </Badge>
                            {field.is_required && (
                              <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-300">
                                Required
                              </Badge>
                            )}
                            {field.field_options.length > 0 && (
                              <span className="text-[10px] text-muted-foreground">
                                {field.field_options.length} option{field.field_options.length !== 1 ? "s" : ""}
                              </span>
                            )}
                            {visLabel && (
                              <Badge variant="outline" className="text-[10px] gap-0.5">
                                <Eye className="w-2.5 h-2.5" />
                                {visLabel}
                              </Badge>
                            )}
                            {field.field_group && (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                {field.field_group}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEdit(field)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive" onClick={() => handleDelete(field.id)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    );
                  })}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Add / Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Field" : "Add Custom Field"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div>
              <Label>Field Name</Label>
              <Input
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                placeholder="e.g. Dietary Restrictions"
                className="mt-1"
              />
            </div>

            <div>
              <Label>Field Type</Label>
              <Select value={fieldType} onValueChange={setFieldType}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FIELD_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {showOptions && (
              <div>
                <Label>Options</Label>
                <div className="space-y-2 mt-1">
                  {options.map((opt, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        value={opt}
                        onChange={(e) => {
                          const next = [...options];
                          next[idx] = e.target.value;
                          setOptions(next);
                        }}
                        placeholder={`Option ${idx + 1}`}
                        className="flex-1"
                      />
                      {options.length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 w-9 p-0 shrink-0"
                          onClick={() => setOptions(options.filter((_, i) => i !== idx))}
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOptions([...options, ""])}
                    className="gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add Option
                  </Button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Switch checked={isRequired} onCheckedChange={setIsRequired} />
              <Label className="cursor-pointer">Required field</Label>
            </div>

            <div>
              <Label>Group (optional)</Label>
              <Input
                value={fieldGroup}
                onChange={(e) => setFieldGroup(e.target.value)}
                placeholder="e.g. Financial Details, Preferences"
                className="mt-1"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Fields with the same group name will be grouped together.
              </p>
            </div>

            <div>
              <Label>Width (desktop)</Label>
              <div className="flex gap-1.5 mt-1">
                {([
                  { v: "full", label: "Full" },
                  { v: "half", label: "1/2" },
                  { v: "quarter", label: "1/4" },
                ] as const).map((opt) => (
                  <Button
                    key={opt.v}
                    type="button"
                    size="sm"
                    variant={fieldWidth === opt.v ? "default" : "outline"}
                    onClick={() => setFieldWidth(opt.v)}
                    className="flex-1"
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                On mobile, all fields are full width.
              </p>
            </div>

            {/* Visibility Rule */}
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                <Label className="text-sm font-medium">Visibility</Label>
              </div>
              <Select value={visibilityMode} onValueChange={(v) => setVisibilityMode(v as "always" | "type_match")}>
                <SelectTrigger className="text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="always">Always visible</SelectItem>
                  <SelectItem value="type_match">Only when {entityTypeLabel} is…</SelectItem>
                </SelectContent>
              </Select>

              {visibilityMode === "type_match" && classificationOptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {classificationOptions.map((opt) => {
                    const isSelected = visibilityTypes.includes(opt.value);
                    return (
                      <Badge
                        key={opt.value}
                        variant={isSelected ? "default" : "outline"}
                        className="cursor-pointer text-xs"
                        onClick={() => {
                          setVisibilityTypes(
                            isSelected
                              ? visibilityTypes.filter((t) => t !== opt.value)
                              : [...visibilityTypes, opt.value]
                          );
                        }}
                      >
                        {opt.label}
                      </Badge>
                    );
                  })}
                </div>
              )}

              {visibilityMode === "type_match" && classificationOptions.length === 0 && (
                <p className="text-xs text-muted-foreground italic">
                  No {entityTypeLabel}s configured yet. Add them in Settings first.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowDialog(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={!fieldName.trim() || saving}>
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                {editing ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomFieldsSettings;
