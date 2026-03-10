import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, LayoutGrid, Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import SeatingPlanBuilder from "./SeatingPlanBuilder";

interface SeatingPlan {
  id: string;
  name: string;
  canvas_data: any;
  width: number;
  height: number;
  created_at: string;
  updated_at: string;
}

interface SeatingPlanSectionProps {
  tripId: string;
}

const SeatingPlanSection = ({ tripId }: SeatingPlanSectionProps) => {
  const [plans, setPlans] = useState<SeatingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const fetchPlans = async () => {
    const { data, error } = await (supabase
      .from("seating_plans" as any)
      .select("*")
      .eq("trip_id", tripId)
      .order("created_at", { ascending: false }) as any);
    if (error) console.error(error);
    setPlans((data as SeatingPlan[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchPlans(); }, [tripId]);

  const createPlan = async () => {
    setCreating(true);
    const { data, error } = await (supabase
      .from("seating_plans" as any)
      .insert({ trip_id: tripId, name: `Seating Plan ${plans.length + 1}` })
      .select()
      .single() as any);
    setCreating(false);
    if (error) { toast.error("Failed to create plan"); return; }
    setPlans(prev => [(data as SeatingPlan), ...prev]);
    setOpenPlanId((data as SeatingPlan).id);
  };

  const deletePlan = async (id: string) => {
    await (supabase.from("seating_plans" as any).delete().eq("id", id) as any);
    setPlans(prev => prev.filter(p => p.id !== id));
    toast.success("Plan deleted");
  };

  const openPlan = plans.find(p => p.id === openPlanId);

  if (openPlan) {
    return (
      <SeatingPlanBuilder
        plan={openPlan}
        onClose={() => { setOpenPlanId(null); fetchPlans(); }}
        onSave={async (canvasData) => {
          await (supabase
            .from("seating_plans" as any)
            .update({ canvas_data: canvasData })
            .eq("id", openPlan.id) as any);
          toast.success("Seating plan saved");
        }}
      />
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-accent" />
          Seating Plans
        </h2>
        <Button size="sm" variant="outline" onClick={createPlan} disabled={creating}>
          {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
          Add New
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : plans.length === 0 ? (
        <div className="text-center py-8 border border-dashed rounded-lg">
          <LayoutGrid className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
          <p className="text-sm text-muted-foreground mb-3">No seating plans yet</p>
          <Button size="sm" onClick={createPlan} disabled={creating}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Create First Plan
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {plans.map((plan) => {
            const tables = (plan.canvas_data?.tables || []).length;
            return (
              <div
                key={plan.id}
                className="group border rounded-lg p-4 hover:border-accent/40 cursor-pointer transition-all"
                onClick={() => setOpenPlanId(plan.id)}
              >
                {/* Mini preview */}
                <div className="bg-muted/30 rounded-md h-28 mb-3 flex items-center justify-center overflow-hidden relative">
                  <SeatingMiniPreview canvasData={plan.canvas_data} width={plan.width} height={plan.height} />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-foreground">{plan.name}</p>
                    <p className="text-[11px] text-muted-foreground">{tables} table{tables !== 1 ? "s" : ""}</p>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); setOpenPlanId(plan.id); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={(e) => { e.stopPropagation(); deletePlan(plan.id); }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// Tiny SVG preview of tables on the canvas
const SeatingMiniPreview = ({ canvasData, width, height }: { canvasData: any; width: number; height: number }) => {
  const tables = canvasData?.tables || [];
  if (tables.length === 0) {
    return <LayoutGrid className="w-6 h-6 text-muted-foreground/30" />;
  }
  const scale = Math.min(200 / width, 100 / height);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      {tables.map((t: any, i: number) => (
        t.shape === "round" ? (
          <circle key={i} cx={t.x} cy={t.y} r={t.radius || 30} fill="hsl(var(--accent) / 0.15)" stroke="hsl(var(--accent) / 0.4)" strokeWidth={2 / scale} />
        ) : (
          <rect key={i} x={t.x - (t.w || 60) / 2} y={t.y - (t.h || 40) / 2} width={t.w || 60} height={t.h || 40} rx={4 / scale} fill="hsl(var(--accent) / 0.15)" stroke="hsl(var(--accent) / 0.4)" strokeWidth={2 / scale} />
        )
      ))}
    </svg>
  );
};

export default SeatingPlanSection;
