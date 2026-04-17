import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, FileText, ToggleLeft, ToggleRight, Trash2, Loader2, Globe, FolderOpen, Search, Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { getInputFields } from "@/lib/form-types";
import { parseSchema } from "@/components/FormRenderer";
import { useOrgId } from "@/hooks/useOrgId";
import UseYourOwnForm from "@/components/admin/forms/UseYourOwnForm";

interface Form {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  fields: any;
  form_type: string;
  submission_count?: number;
}

const AdminForms = () => {
  const { orgId } = useOrgId();
  const [forms, setForms] = useState<Form[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createType, setCreateType] = useState<"external" | "internal" | null>(null);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "external" | "internal">("all");

  const fetchForms = async () => {
    if (!orgId) return;
    const { data } = await supabase
      .from("forms" as any)
      .select("*, form_submissions(count)")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }) as any;
    const mapped = (data || []).map((f: any) => ({
      ...f,
      submission_count: f.form_submissions?.[0]?.count || 0,
    }));
    setForms(mapped);
    setLoading(false);
  };

  useEffect(() => { fetchForms(); }, [orgId]);

  const createForm = async (type: "external" | "internal") => {
    setCreating(true);
    setCreateType(null);
    const defaultFields = type === "external"
      ? [
          { id: crypto.randomUUID(), label: "First Name", type: "text", required: true, placeholder: "Jane" },
          { id: crypto.randomUUID(), label: "Last Name", type: "text", required: true, placeholder: "Doe" },
          { id: crypto.randomUUID(), label: "Email", type: "email", required: true, placeholder: "jane@example.com" },
          { id: crypto.randomUUID(), label: "Phone", type: "tel", required: false, placeholder: "(250) 555-1234" },
          { id: crypto.randomUUID(), label: "Message", type: "textarea", required: false, placeholder: "Tell us about your event..." },
        ]
      : [
          { id: crypto.randomUUID(), label: "Dietary Restrictions", type: "text", required: false, placeholder: "Any dietary needs?" },
          { id: crypto.randomUUID(), label: "Special Requests", type: "textarea", required: false, placeholder: "Any additional details..." },
        ];
    const { data, error } = await (supabase.from("forms" as any) as any).insert({
      name: type === "external" ? "New Lead Form" : "New Internal Form",
      fields: defaultFields,
      form_type: type,
      org_id: orgId,
    }).select().single();
    setCreating(false);
    if (error) { toast.error("Failed to create form"); return; }
    toast.success("Form created");
    fetchForms();
  };

  const toggleActive = async (e: React.MouseEvent, id: string, current: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    setForms((prev) => prev.map((f) => f.id === id ? { ...f, is_active: !current } : f));
    const { error } = await (supabase.from("forms" as any) as any).update({ is_active: !current }).eq("id", id);
    if (error) {
      setForms((prev) => prev.map((f) => f.id === id ? { ...f, is_active: current } : f));
      toast.error("Failed to update form status");
    }
  };

  const deleteForm = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm("Delete this form and all its submissions?")) return;
    await (supabase.from("forms" as any) as any).delete().eq("id", id);
    toast.success("Form deleted");
    fetchForms();
  };

  const getFieldCount = (fields: any) => {
    try { return getInputFields(parseSchema(fields)).length; } catch { return 0; }
  };

  const filtered = forms.filter((f) => {
    if (filterType !== "all" && f.form_type !== filterType) return false;
    if (search && !f.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const externalCount = forms.filter((f) => f.form_type === "external").length;
  const internalCount = forms.filter((f) => f.form_type === "internal").length;

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <UpgradeGate minTier="package_two" featureName="Forms">
    <div className="w-full">
      <AdminPageHeader title="Forms">
        <div className="relative">
          <Button onClick={() => setCreateType(createType ? null : "external")} disabled={creating} className="gap-2">
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            New Form
          </Button>
          {createType !== null && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setCreateType(null)} />
              <div className="absolute right-0 top-full mt-2 z-50 bg-card border border-border rounded-xl shadow-lg p-2 min-w-[240px]">
                <button onClick={() => createForm("external")} className="w-full flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors text-left">
                  <Globe className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">External Form</p>
                    <p className="text-[11px] text-muted-foreground">Creates new contacts from submissions. Embeddable on your website.</p>
                  </div>
                </button>
                <button onClick={() => createForm("internal")} className="w-full flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors text-left">
                  <FolderOpen className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Internal Form</p>
                    <p className="text-[11px] text-muted-foreground">Collects info from existing contacts. Can be attached to events.</p>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </AdminPageHeader>

      <Tabs defaultValue="forms" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="forms" className="gap-2">
            <FileText className="w-4 h-4" /> My Forms
          </TabsTrigger>
          <TabsTrigger value="email-gateway" className="gap-2">
            <Mail className="w-4 h-4" /> Use Your Own Form
          </TabsTrigger>
        </TabsList>

        <TabsContent value="forms" className="mt-0">

            New Form
          </Button>
          {createType !== null && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setCreateType(null)} />
              <div className="absolute right-0 top-full mt-2 z-50 bg-card border border-border rounded-xl shadow-lg p-2 min-w-[240px]">
                <button onClick={() => createForm("external")} className="w-full flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors text-left">
                  <Globe className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">External Form</p>
                    <p className="text-[11px] text-muted-foreground">Creates new contacts from submissions. Embeddable on your website.</p>
                  </div>
                </button>
                <button onClick={() => createForm("internal")} className="w-full flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors text-left">
                  <FolderOpen className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">Internal Form</p>
                    <p className="text-[11px] text-muted-foreground">Collects info from existing contacts. Can be attached to events.</p>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </AdminPageHeader>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: "Total Forms", value: forms.length, filterVal: "all", icon: FileText, iconBg: "bg-icon-sky", iconColor: "text-primary" },
          { label: "External", value: externalCount, filterVal: "external", icon: FileText, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
          { label: "Internal", value: internalCount, filterVal: "internal", icon: FileText, iconBg: "bg-icon-lavender", iconColor: "text-primary" },
        ].map((stat) => (
          <button
            key={stat.filterVal}
            onClick={() => setFilterType(stat.filterVal as "all" | "external" | "internal")}
            className={cn(
              "rounded-xl border bg-card p-5 text-left transition-all hover:shadow-md",
              filterType === stat.filterVal && "border-primary/40 bg-primary/5"
            )}
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                <stat.icon className={`w-5 h-5 ${stat.iconColor}`} />
              </div>
            </div>
            <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
            <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search forms…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      {forms.length === 0 ? (
        <div className="border border-dashed border-border rounded-xl p-12 text-center">
          <div className="w-14 h-14 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
            <FileText className="w-6 h-6 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground mb-1">No forms yet.</p>
          <p className="text-xs text-muted-foreground mb-4">Create a form to start capturing leads or collecting event details.</p>
          <Button onClick={() => setCreateType("external")} disabled={creating} variant="outline" className="gap-2">
            <Plus className="w-4 h-4" /> Create First Form
          </Button>
        </div>
      ) : (
        <div className="border border-border rounded-xl overflow-hidden bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left py-3 px-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Name</th>
                  <th className="text-left py-3 px-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Type</th>
                  <th className="text-left py-3 px-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Status</th>
                  <th className="text-center py-3 px-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Fields</th>
                  <th className="text-center py-3 px-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Submissions</th>
                  <th className="text-left py-3 px-4 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Created</th>
                  <th className="py-3 px-4" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((form) => (
                  <tr key={form.id} className="border-b border-border last:border-0 hover:bg-muted/20 transition-colors group">
                    <td className="py-3 px-4">
                      <Link to={`/admin/forms/${form.id}`} className="font-medium text-foreground hover:text-accent transition-colors">
                        {form.name}
                      </Link>
                      {form.description && <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">{form.description}</p>}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${form.form_type === "external" ? "bg-blue-500/10 text-blue-600" : "bg-purple-500/10 text-purple-600"}`}>
                        {form.form_type === "external" ? "External" : "Internal"}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${form.is_active ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"}`}>
                        {form.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-muted-foreground">{getFieldCount(form.fields)}</td>
                    <td className="py-3 px-4 text-center text-muted-foreground">{form.submission_count || 0}</td>
                    <td className="py-3 px-4 text-muted-foreground text-xs">{new Date(form.created_at).toLocaleDateString()}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1 justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={(e) => toggleActive(e, form.id, form.is_active)} className="text-muted-foreground hover:text-accent transition-colors p-1.5 rounded-lg hover:bg-accent/10">
                          {form.is_active ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                        </button>
                        <button onClick={(e) => deleteForm(e, form.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-destructive/10">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} className="text-center py-8 text-muted-foreground text-sm">No forms match your filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </TabsContent>

        <TabsContent value="email-gateway" className="mt-0">
          <UseYourOwnForm />
        </TabsContent>
      </Tabs>
    </div>
    </UpgradeGate>
  );
};

export default AdminForms;
