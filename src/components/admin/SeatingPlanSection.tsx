import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, LayoutGrid, Pencil, Trash2, Loader2, Building2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";

const formatTimeAgo = (date: Date) => {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString();
};

interface SeatingPlan {
  id: string;
  name: string;
  canvas_data: any;
  width: number;
  height: number;
  created_at: string;
  updated_at: string;
}

interface VenueRoom {
  id: string;
  name: string;
  width_ft: number;
  height_ft: number;
  canvas_data: any;
  vendor_name: string;
}

interface SeatingPlanSectionProps {
  tripId: string;
}

const SeatingPlanSection = ({ tripId }: SeatingPlanSectionProps) => {
  const [plans, setPlans] = useState<SeatingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const [venueRooms, setVenueRooms] = useState<VenueRoom[]>([]);
  const [venueName, setVenueName] = useState("");
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const navigate = useNavigate();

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

  const checkVenueTemplates = async (): Promise<{ rooms: VenueRoom[]; venue: string }> => {
    // Get location vendors for this trip
    const { data: tvs, error: vendorsError } = await (supabase
      .from("trip_vendors" as any)
      .select("vendor_id, vendors:vendor_id(name, vendor_type, category)")
      .eq("trip_id", tripId) as any);

    if (vendorsError) {
      console.error("Failed to load trip vendors for floor plan templates", vendorsError);
      return { rooms: [], venue: "" };
    }

    const normalize = (value?: string | null) => value?.trim().toLowerCase() || "";
    
    const locationVendors = ((tvs as any[]) || [])
      .filter((tv: any) => {
        const vendorType = normalize(tv.vendors?.vendor_type);
        const category = normalize(tv.vendors?.category);
        return vendorType === "location" || vendorType === "venue" || category === "venue" || category === "location";
      });
    
    if (locationVendors.length === 0) return { rooms: [], venue: "" };

    const vendorIds = locationVendors.map((tv: any) => tv.vendor_id);
    const vendorNameMap: Record<string, string> = {};
    locationVendors.forEach((tv: any) => {
      vendorNameMap[tv.vendor_id] = tv.vendors?.name || "Venue";
    });

    const { data: rooms, error: roomsError } = await (supabase
      .from("vendor_rooms" as any)
      .select("id, name, width_ft, height_ft, canvas_data, vendor_id")
      .in("vendor_id", vendorIds)
      .order("sort_order") as any);

    if (roomsError) {
      console.error("Failed to load venue room templates", roomsError);
      return { rooms: [], venue: "" };
    }

    const enrichedRooms: VenueRoom[] = ((rooms as any[]) || []).map((r: any) => ({
      ...r,
      vendor_name: vendorNameMap[r.vendor_id] || "Venue",
    }));

    return {
      rooms: enrichedRooms,
      venue: locationVendors[0]?.vendors?.name || "Venue",
    };
  };

  const handleCreatePlan = async () => {
    setLoadingTemplates(true);
    const { rooms, venue } = await checkVenueTemplates();
    setLoadingTemplates(false);

    if (rooms.length > 0) {
      setVenueRooms(rooms);
      setVenueName(venue);
      setShowTemplateDialog(true);
    } else {
      await createFromScratch();
    }
  };

  const createFromScratch = async () => {
    setCreating(true);
    setShowTemplateDialog(false);
    const { data, error } = await (supabase
      .from("seating_plans" as any)
      .insert({ trip_id: tripId, name: `Floor Plan ${plans.length + 1}` })
      .select()
      .single() as any);
    setCreating(false);
    if (error) { toast.error("Failed to create plan"); return; }
    navigate(`/admin/events/${tripId}/floor-plan/${(data as SeatingPlan).id}`);
  };

  const createFromTemplate = async (room: VenueRoom) => {
    setCreating(true);
    setShowTemplateDialog(false);
    const { data, error } = await (supabase
      .from("seating_plans" as any)
      .insert({
        trip_id: tripId,
        name: room.name,
        width: room.width_ft * 12,
        height: room.height_ft * 12,
        canvas_data: room.canvas_data || {},
      })
      .select()
      .single() as any);
    setCreating(false);
    if (error) { toast.error("Failed to create plan"); return; }
    toast.success(`Created from template: ${room.name}`);
    navigate(`/admin/events/${tripId}/floor-plan/${(data as SeatingPlan).id}`);
  };

  const deletePlan = async (id: string) => {
    await (supabase.from("seating_plans" as any).delete().eq("id", id) as any);
    setPlans(prev => prev.filter(p => p.id !== id));
    toast.success("Plan deleted");
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-accent" />
          Floor Plans
        </h2>
        <Button size="sm" variant="outline" onClick={handleCreatePlan} disabled={creating || loadingTemplates}>
          {(creating || loadingTemplates) ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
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
          <p className="text-sm text-muted-foreground mb-3">No floor plans yet</p>
          <Button size="sm" onClick={handleCreatePlan} disabled={creating || loadingTemplates}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Create First Plan
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {plans.map((plan) => {
            const tables = (plan.canvas_data?.tables || []);
            const tableCount = tables.filter((t: any) => t.seats > 0).length;
            const totalSeats = tables.reduce((a: number, t: any) => a + (t.seats || 0), 0);
            const seatedGuests = tables.reduce((a: number, t: any) => {
              const assignments = t.guestAssignments || t.assignments || {};
              return a + Object.keys(assignments).length;
            }, 0);
            const updatedAt = plan.updated_at || plan.created_at;
            const updatedDate = new Date(updatedAt);
            const timeAgo = formatTimeAgo(updatedDate);

            return (
              <div
                key={plan.id}
                className="group border rounded-lg p-4 hover:border-accent/40 cursor-pointer transition-all"
                onClick={() => navigate(`/admin/events/${tripId}/floor-plan/${plan.id}`)}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-md bg-accent/10 flex items-center justify-center">
                      <LayoutGrid className="w-4 h-4 text-accent" />
                    </div>
                    <p className="text-sm font-medium text-foreground">{plan.name}</p>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={(e) => { e.stopPropagation(); navigate(`/admin/events/${tripId}/floor-plan/${plan.id}`); }}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={(e) => { e.stopPropagation(); deletePlan(plan.id); }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-muted/30 rounded-md py-2 px-1">
                    <p className="text-base font-semibold text-foreground">{tableCount}</p>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Tables</p>
                  </div>
                  <div className="bg-muted/30 rounded-md py-2 px-1">
                    <p className="text-base font-semibold text-foreground">{totalSeats}</p>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Seats</p>
                  </div>
                  <div className="bg-muted/30 rounded-md py-2 px-1">
                    <p className="text-base font-semibold text-foreground">{seatedGuests}</p>
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Seated</p>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground mt-2.5">
                  Updated {timeAgo}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Venue Template Selection Dialog */}
      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-accent" />
              Start from a venue template?
            </DialogTitle>
            <DialogDescription>
              We see your event is at <span className="font-semibold text-foreground">{venueName}</span>. Would you like to start with a saved room layout or from scratch?
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 max-h-64 overflow-y-auto py-2">
            {venueRooms.map((room) => {
              const tableCount = (room.canvas_data?.tables || []).length;
              return (
                <button
                  key={room.id}
                  onClick={() => createFromTemplate(room)}
                  className="w-full flex items-center gap-3 p-3 rounded-lg border border-border hover:border-accent/50 hover:bg-accent/5 transition-all text-left group"
                >
                  <div className="w-16 h-12 bg-muted/40 rounded-md flex items-center justify-center shrink-0 overflow-hidden">
                    {room.canvas_data?.tables?.length > 0 ? (
                      <svg viewBox={`0 0 ${room.width_ft * 12} ${room.height_ft * 12}`} className="w-full h-full p-1" preserveAspectRatio="xMidYMid meet">
                        {(room.canvas_data.tables as any[]).map((t: any, i: number) => (
                          t.shape === "round" || t.shape === "highboy" ? (
                            <circle key={i} cx={t.x} cy={t.y} r={t.radius || 30} fill="hsl(var(--accent) / 0.2)" stroke="hsl(var(--accent) / 0.5)" strokeWidth={2} />
                          ) : (
                            <rect key={i} x={t.x - (t.w || 60) / 2} y={t.y - (t.h || 40) / 2} width={t.w || 60} height={t.h || 40} rx={3} fill="hsl(var(--accent) / 0.2)" stroke="hsl(var(--accent) / 0.5)" strokeWidth={2} />
                          )
                        ))}
                      </svg>
                    ) : (
                      <LayoutGrid className="w-4 h-4 text-muted-foreground/40" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{room.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {room.width_ft}×{room.height_ft} ft
                      {tableCount > 0 && ` · ${tableCount} element${tableCount !== 1 ? "s" : ""}`}
                    </p>
                  </div>
                  <Sparkles className="w-4 h-4 text-accent opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </button>
              );
            })}
          </div>

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={() => setShowTemplateDialog(false)} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button variant="default" onClick={createFromScratch} disabled={creating} className="w-full sm:w-auto">
              {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
              Start from scratch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const SeatingMiniPreview = ({ canvasData, width, height }: { canvasData: any; width: number; height: number }) => {
  const tables = canvasData?.tables || [];
  if (tables.length === 0) {
    return <LayoutGrid className="w-6 h-6 text-muted-foreground/30" />;
  }
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
      {tables.map((t: any, i: number) => (
        t.shape === "round" || t.shape === "highboy" ? (
          <circle key={i} cx={t.x} cy={t.y} r={t.radius || 30} fill="hsl(var(--accent) / 0.15)" stroke="hsl(var(--accent) / 0.4)" strokeWidth={2} />
        ) : (
          <rect key={i} x={t.x - (t.w || 60) / 2} y={t.y - (t.h || 40) / 2} width={t.w || 60} height={t.h || 40} rx={3} fill="hsl(var(--accent) / 0.15)" stroke="hsl(var(--accent) / 0.4)" strokeWidth={2} />
        )
      ))}
    </svg>
  );
};

export default SeatingPlanSection;
