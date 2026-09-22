import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Copy, Star, FileText, Sparkles, Send } from "lucide-react";
import { toast } from "sonner";

const TARGET_LABELS: Record<string, string> = {
  itinerary_admin: "Admin",
  itinerary_client: "Client",
  itinerary_vendor: "Company",
};

interface Design {
  id: string;
  name: string;
  is_default: boolean;
  is_industry: boolean;
  org_id: string | null;
  updated_at: string;
}

export default function ItineraryDesignsSettings() {
  const { orgId } = useOrgId();
  const navigate = useNavigate();
  const [designs, setDesigns] = useState<Design[]>([]);
  const [publications, setPublications] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const { data, error } = await supabase
      .from("itinerary_designs")
      .select("id,name,is_default,is_industry,org_id,updated_at")
      .order("is_industry", { ascending: true })
      .order("updated_at", { ascending: false });
    if (error) toast.error(error.message);
    setDesigns((data ?? []) as Design[]);
    const { data: pubs } = await (supabase.from("pdf_target_publications" as any) as any)
      .select("design_id,target")
      .in("target", ["itinerary_admin", "itinerary_client", "itinerary_vendor"]);
    const map: Record<string, string[]> = {};
    ((pubs as any[]) || []).forEach((p: any) => {
      (map[p.design_id] ||= []).push(p.target);
    });
    setPublications(map);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function duplicate(d: Design) {
    if (!orgId) return;
    const { data: src } = await supabase.from("itinerary_designs").select("canvas").eq("id", d.id).maybeSingle();
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("itinerary_designs")
      .insert([{ name: `${d.name} (copy)`, canvas: (src?.canvas as any) ?? {}, org_id: orgId, is_default: false, is_industry: false, created_by: user?.id }])
      .select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success("Duplicated");
    navigate(`/admin/itinerary-designs/${data.id}`);
  }

  async function makeDefault(d: Design) {
    if (!orgId) return;
    await supabase.from("itinerary_designs").update({ is_default: false }).eq("org_id", orgId);
    const { error } = await supabase.from("itinerary_designs").update({ is_default: true }).eq("id", d.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Default updated");
    load();
  }

  async function remove(d: Design) {
    if (!confirm(`Delete "${d.name}"?`)) return;
    const { error } = await supabase.from("itinerary_designs").delete().eq("id", d.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Deleted");
    load();
  }

  const orgDesigns = designs.filter(d => !d.is_industry);
  const industryDesigns = designs.filter(d => d.is_industry);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Itinerary PDF Designs</h2>
          <p className="text-sm text-muted-foreground">Drag-and-drop layouts for downloadable itinerary PDFs.</p>
        </div>
        <Button onClick={() => navigate("/admin/itinerary-designs/new")}>
          <Plus className="w-4 h-4 mr-1" /> New Design
        </Button>
      </div>

      <section className="space-y-2">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Your Designs</div>
        {loading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : orgDesigns.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground border-dashed">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
            No designs yet. Start from scratch or duplicate an industry preset below.
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {orgDesigns.map(d => (
              <Card key={d.id} className="p-4 group">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/admin/itinerary-designs/${d.id}`} className="flex-1 min-w-0">
                    <div className="font-medium truncate">{d.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">Updated {new Date(d.updated_at).toLocaleDateString()}</div>
                  </Link>
                  {(publications[d.id]?.length ?? 0) > 0 && (
                    <Badge variant="secondary" className="gap-1 shrink-0">
                      <Send className="w-3 h-3" />
                      {publications[d.id].map(t => TARGET_LABELS[t] ?? t).join(" • ")}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1 mt-3">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/admin/itinerary-designs/${d.id}`)}>
                    <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => duplicate(d)} title="Duplicate">
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  {!d.is_default && (
                    <Button size="sm" variant="ghost" onClick={() => makeDefault(d)} title="Set default">
                      <Star className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => remove(d)} className="text-destructive hover:text-destructive ml-auto">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {industryDesigns.length > 0 && (
        <section className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Industry Presets
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {industryDesigns.map(d => (
              <Card key={d.id} className="p-4 border-primary/20">
                <div className="font-medium truncate">{d.name}</div>
                <div className="text-xs text-muted-foreground mt-0.5">Curated preset</div>
                <div className="flex items-center gap-1 mt-3">
                  <Button size="sm" variant="outline" onClick={() => duplicate(d)}>
                    <Copy className="w-3.5 h-3.5 mr-1" /> Use This
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
