import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardList, Plus, Trash2, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface TripForm {
  id: string;
  form_id: string;
  forms: {
    id: string;
    name: string;
    description: string | null;
    is_active: boolean;
  } | null;
}

interface AvailableForm {
  id: string;
  name: string;
}

const TripFormsSection = ({ tripId }: { tripId: string }) => {
  const [tripForms, setTripForms] = useState<TripForm[]>([]);
  const [availableForms, setAvailableForms] = useState<AvailableForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState("");
  const [adding, setAdding] = useState(false);

  const fetchData = async () => {
    const [{ data: tf }, { data: allForms }] = await Promise.all([
      (supabase.from("trip_forms" as any) as any)
        .select("id, form_id, forms:form_id(id, name, description, is_active)")
        .eq("trip_id", tripId),
      (supabase.from("forms" as any) as any)
        .select("id, name")
        .eq("is_active", true)
        .eq("form_type", "internal")
        .order("name"),
    ]);
    setTripForms((tf as TripForm[]) || []);
    const linkedIds = new Set(((tf as TripForm[]) || []).map((t) => t.form_id));
    setAvailableForms(((allForms as AvailableForm[]) || []).filter((f) => !linkedIds.has(f.id)));
  };

  useEffect(() => { fetchData(); }, [tripId]);

  const addForm = async () => {
    if (!selectedFormId) return;
    setAdding(true);
    await (supabase.from("trip_forms" as any) as any).insert({
      trip_id: tripId,
      form_id: selectedFormId,
    });
    setSelectedFormId("");
    setAdding(false);
    fetchData();
    toast.success("Form linked to event");
  };

  const removeForm = async (id: string) => {
    await (supabase.from("trip_forms" as any) as any).delete().eq("id", id);
    fetchData();
    toast.success("Form unlinked");
  };

  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <ClipboardList className="w-4 h-4 text-accent" />
          </span>
          Forms
        </h2>
      </div>

      {/* Add form */}
      {availableForms.length > 0 && (
        <div className="flex items-center gap-2 mb-4">
          <Select value={selectedFormId} onValueChange={setSelectedFormId}>
            <SelectTrigger className="flex-1 h-9 text-sm">
              <SelectValue placeholder="Select a form to attach…" />
            </SelectTrigger>
            <SelectContent>
              {availableForms.map((f) => (
                <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" onClick={addForm} disabled={!selectedFormId || adding} className="gap-1.5">
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Attach
          </Button>
        </div>
      )}

      {tripForms.length === 0 ? (
        <p className="text-sm text-muted-foreground">No forms attached to this event yet.</p>
      ) : (
        <div className="space-y-2">
          {tripForms.map((tf) => {
            const form = tf.forms;
            if (!form) return null;
            const formUrl = `${window.location.origin}/forms/${form.id}`;
            return (
              <div key={tf.id} className="flex items-center justify-between p-3 bg-muted/30 border border-border rounded-sm">
                <div className="flex items-center gap-3 min-w-0">
                  <ClipboardList className="w-4 h-4 text-accent shrink-0" />
                  <div className="min-w-0">
                    <Link to={`/admin/forms/${form.id}`} className="text-sm font-sans font-medium text-foreground hover:text-accent transition-colors truncate block">
                      {form.name}
                    </Link>
                    {form.description && <p className="text-[10px] text-muted-foreground truncate">{form.description}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a href={formUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-accent transition-colors p-1">
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button onClick={() => removeForm(tf.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TripFormsSection;
