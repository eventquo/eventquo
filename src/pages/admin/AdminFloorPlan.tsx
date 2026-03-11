import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import SeatingPlanBuilder from "@/components/admin/SeatingPlanBuilder";
import { toast } from "sonner";

const AdminFloorPlan = () => {
  const { tripId, planId } = useParams<{ tripId: string; planId: string }>();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const { data, error } = await (supabase
        .from("seating_plans" as any)
        .select("*")
        .eq("id", planId)
        .single() as any);
      if (error || !data) {
        toast.error("Floor plan not found");
        navigate(`/admin/events/${tripId}`);
        return;
      }
      setPlan(data);
      setLoading(false);
    };
    load();
  }, [planId, tripId, navigate]);

  if (loading || !plan) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <SeatingPlanBuilder
      plan={plan}
      onClose={() => navigate(`/admin/events/${tripId}`)}
      onSave={async (canvasData) => {
        const updates: any = { canvas_data: canvasData, name: canvasData._name };
        if (canvasData.canvasWidth) updates.width = canvasData.canvasWidth;
        if (canvasData.canvasHeight) updates.height = canvasData.canvasHeight;
        await (supabase
          .from("seating_plans" as any)
          .update(updates)
          .eq("id", plan.id) as any);
        toast.success("Floor plan saved");
      }}
    />
  );
};

export default AdminFloorPlan;
