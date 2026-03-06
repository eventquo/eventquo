import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, FileText, ToggleLeft, ToggleRight, Trash2, Loader2, Globe, FolderOpen } from "lucide-react";
import { toast } from "sonner";

interface Form {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  fields: any[];
  form_type: string;
}

const AdminForms = () => {
  const [forms, setForms] = useState<Form[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createType, setCreateType] = useState<"external" | "internal" | null>(null);

  const fetchForms = async () => {
    const { data } = await supabase
      .from("forms" as any)
      .select("*")
      .order("created_at", { ascending: false }) as any;
    setForms((data as Form[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchForms(); }, []);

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
    }).select().single();
    setCreating(false);
    if (error) { toast.error("Failed to create form"); return; }
    toast.success("Form created");
    fetchForms();
  };

  const toggleActive = async (id: string, current: boolean) => {
    await (supabase.from("forms" as any) as any).update({ is_active: !current }).eq("id", id);
    fetchForms();
  };

  const deleteForm = async (id: string) => {
    if (!window.confirm("Delete this form and all its submissions?")) return;
    await (supabase.from("forms" as any) as any).delete().eq("id", id);
    toast.success("Form deleted");
    fetchForms();
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-serif font-bold text-foreground">Forms</h1>
          <p className="text-sm text-muted-foreground">Create external lead capture forms or internal event forms.</p>
        </div>
        <div className="relative">
          <Button onClick={() => setCreateType(createType ? null : "external")} disabled={creating} className="gap-2">
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            New Form
          </Button>
          {createType !== null && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setCreateType(null)} />
              <div className="absolute right-0 top-full mt-2 z-50 bg-card border border-border rounded-xl shadow-lg p-2 min-w-[240px]">
                <button
                  onClick={() => createForm("external")}
                  className="w-full flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors text-left"
                >
                  <Globe className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">External Form</p>
                    <p className="text-[11px] text-muted-foreground">Creates new contacts from submissions. Embeddable on your website.</p>
                  </div>
                </button>
                <button
                  onClick={() => createForm("internal")}
                  className="w-full flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors text-left"
                >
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
        <div className="space-y-3">
          {forms.map((form) => (
            <div key={form.id} className="group bg-card border border-border rounded-xl p-5 hover:border-accent/30 hover:shadow-md transition-all duration-300">
              <div className="flex items-start justify-between gap-4">
                <Link to={`/admin/forms/${form.id}`} className="flex-1 min-w-0">
                  <h3 className="text-base font-medium text-foreground hover:text-accent transition-colors">{form.name}</h3>
                  {form.description && <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">{form.description}</p>}
                  <div className="flex items-center gap-3 mt-2">
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${form.form_type === "external" ? "bg-blue-500/10 text-blue-600" : "bg-purple-500/10 text-purple-600"}`}>
                      {form.form_type === "external" ? "External" : "Internal"}
                    </span>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${form.is_active ? "bg-accent/10 text-accent" : "bg-muted text-muted-foreground"}`}>
                      {form.is_active ? "Active" : "Inactive"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{form.fields?.length || 0} fields</span>
                    <span className="text-[11px] text-muted-foreground">{new Date(form.created_at).toLocaleDateString()}</span>
                  </div>
                </Link>
                <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => toggleActive(form.id, form.is_active)} className="text-muted-foreground hover:text-accent transition-colors p-1.5 rounded-lg hover:bg-accent/10">
                    {form.is_active ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                  </button>
                  <button onClick={() => deleteForm(form.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-destructive/10">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminForms;
