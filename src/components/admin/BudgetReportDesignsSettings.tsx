import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Copy, Star, FileText, Send } from "lucide-react";
import { toast } from "sonner";

interface Design {
  id: string;
  name: string;
  is_default: boolean;
  is_industry: boolean;
  org_id: string | null;
  updated_at: string;
}

export default function BudgetReportDesignsSettings() {
  const { orgId } = useOrgId();
  const navigate = useNavigate();
  const [designs, setDesigns] = useState<Design[]>([]);
  const [publishedIds, setPublishedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const { data, error } = await (supabase.from("budget_report_designs" as any) as any)
      .select("id,name,is_default,is_industry,org_id,updated_at")
      .order("updated_at", { ascending: false });
    if (error) toast.error(error.message);
    setDesigns((data ?? []) as Design[]);
    const { data: pubs } = await (supabase.from("pdf_target_publications" as any) as any)
      .select("design_id").eq("target", "budget_report");
    setPublishedIds(new Set(((pubs as any[]) || []).map((p: any) => p.design_id)));
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function duplicate(d: Design) {
    if (!orgId) return;
    const { data: src } = await (supabase.from("budget_report_designs" as any) as any).select("canvas").eq("id", d.id).maybeSingle();
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await (supabase.from("budget_report_designs" as any) as any)
      .insert([{ name: `${d.name} (copy)`, canvas: (src as any)?.canvas ?? {}, org_id: orgId, is_default: false, is_industry: false, created_by: user?.id }])
      .select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success("Duplicated");
    navigate(`/admin/budget-designs/${(data as any).id}`);
  }

  async function makeDefault(d: Design) {
    if (!orgId) return;
    await (supabase.from("budget_report_designs" as any) as any).update({ is_default: false }).eq("org_id", orgId);
    const { error } = await (supabase.from("budget_report_designs" as any) as any).update({ is_default: true }).eq("id", d.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Default updated");
    load();
  }

  async function remove(d: Design) {
    if (!confirm(`Delete "${d.name}"?`)) return;
    const { error } = await (supabase.from("budget_report_designs" as any) as any).delete().eq("id", d.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted");
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Budget Report PDF Designs</h2>
          <p className="text-sm text-muted-foreground">Drag-and-drop layouts for downloadable budget report PDFs.</p>
        </div>
        <Button onClick={() => navigate("/admin/budget-designs/new")}>
          <Plus className="w-4 h-4 mr-1" /> New Design
        </Button>
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : designs.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground border-dashed">
          <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
          No designs yet. Create your first budget report template.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {designs.map(d => (
            <Card key={d.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/admin/budget-designs/${d.id}`} className="flex-1 min-w-0">
                  <div className="font-medium truncate">{d.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Updated {new Date(d.updated_at).toLocaleDateString()}</div>
                </Link>
                {publishedIds.has(d.id) && (
                  <Badge variant="secondary" className="gap-1 shrink-0"><Send className="w-3 h-3" /> Published</Badge>
                )}
              </div>
              <div className="flex items-center gap-1 mt-3">
                <Button size="sm" variant="outline" onClick={() => navigate(`/admin/budget-designs/${d.id}`)}>
                  <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                </Button>
                <Button size="sm" variant="ghost" onClick={() => duplicate(d)} title="Duplicate"><Copy className="w-3.5 h-3.5" /></Button>
                {!d.is_default && (
                  <Button size="sm" variant="ghost" onClick={() => makeDefault(d)} title="Set default"><Star className="w-3.5 h-3.5" /></Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => remove(d)} className="text-destructive hover:text-destructive ml-auto">
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
