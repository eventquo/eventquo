import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, HandCoins, MapPin, Clock, Calendar, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";

interface OpenShift {
  id: string;
  title: string;
  description: string | null;
  shift_date: string | null;
  start_time: string | null;
  end_time: string | null;
  hourly_rate: number | null;
  slots_available: number;
  slots_filled: number;
  status: string;
  trip_id: string | null;
  tripName?: string;
  myClaim?: { id: string; status: string } | null;
}

const StaffOpenShifts = () => {
  const { user } = useAuth();
  const [shifts, setShifts] = useState<OpenShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState<string | null>(null);

  const fetchShifts = async () => {
    if (!user) return;

    // Get org_id for staff member
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("user_id", user.id)
      .eq("role", "staff")
      .maybeSingle();

    if (!roleData?.org_id) {
      setLoading(false);
      return;
    }

    const { data: openShifts } = await supabase
      .from("open_shifts")
      .select("*")
      .eq("org_id", roleData.org_id)
      .eq("status", "open")
      .order("shift_date", { ascending: true });

    if (!openShifts || openShifts.length === 0) {
      setShifts([]);
      setLoading(false);
      return;
    }

    // Get trip names
    const tripIds = [...new Set(openShifts.filter(s => s.trip_id).map(s => s.trip_id!))] as string[];
    const { data: trips } = tripIds.length > 0
      ? await supabase.from("trips").select("id, name").in("id", tripIds)
      : { data: [] };
    const tripMap = new Map((trips || []).map(t => [t.id, t.name]));

    // Get user's claims
    const shiftIds = openShifts.map(s => s.id);
    const { data: myClaims } = await supabase
      .from("shift_claims")
      .select("id, shift_id, status")
      .eq("user_id", user.id)
      .in("shift_id", shiftIds);

    const claimMap = new Map((myClaims || []).map(c => [c.shift_id, { id: c.id, status: c.status }]));

    const merged: OpenShift[] = openShifts.map(s => ({
      ...s,
      tripName: s.trip_id ? tripMap.get(s.trip_id) || undefined : undefined,
      myClaim: claimMap.get(s.id) || null,
    }));

    setShifts(merged);
    setLoading(false);
  };

  useEffect(() => { fetchShifts(); }, [user]);

  const handleClaim = async (shiftId: string) => {
    if (!user) return;
    setClaiming(shiftId);
    const { error } = await supabase
      .from("shift_claims")
      .insert({ shift_id: shiftId, user_id: user.id, status: "pending" });
    if (error) {
      toast.error("Failed to claim shift");
      console.error(error);
    } else {
      toast.success("Shift claimed! Waiting for approval.");
      fetchShifts();
    }
    setClaiming(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Open Shifts | Staff Portal | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Open Shifts</h1>
        <p className="text-sm text-muted-foreground mt-1">Browse and pick up available shifts.</p>
      </div>

      {shifts.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
          <HandCoins className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No open shifts available right now.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {shifts.map((shift) => {
            const spotsLeft = shift.slots_available - shift.slots_filled;
            const claimed = shift.myClaim;

            return (
              <div key={shift.id} className="bg-background border border-border rounded-lg p-5 flex flex-col">
                <div className="flex items-start justify-between mb-3">
                  <h3 className="text-base font-serif font-medium text-foreground">{shift.title}</h3>
                  {claimed ? (
                    <Badge variant="outline" className={claimed.status === "approved" ? "border-green-500 text-green-700" : "border-accent text-accent"}>
                      {claimed.status === "approved" ? "Approved" : "Pending"}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      {spotsLeft} spot{spotsLeft !== 1 ? "s" : ""} left
                    </Badge>
                  )}
                </div>

                {shift.description && (
                  <p className="text-sm text-muted-foreground mb-3">{shift.description}</p>
                )}

                <div className="space-y-1.5 mb-4 text-sm text-muted-foreground">
                  {shift.shift_date && (
                    <p className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5" />
                      {format(parseISO(shift.shift_date), "EEE, MMM d, yyyy")}
                    </p>
                  )}
                  {shift.start_time && (
                    <p className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5" />
                      {shift.start_time.slice(0, 5)}
                      {shift.end_time ? ` – ${shift.end_time.slice(0, 5)}` : ""}
                    </p>
                  )}
                  {shift.tripName && (
                    <p className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5" /> {shift.tripName}
                    </p>
                  )}
                  {shift.hourly_rate != null && shift.hourly_rate > 0 && (
                    <p className="flex items-center gap-2">
                      <HandCoins className="w-3.5 h-3.5" /> ${shift.hourly_rate.toFixed(2)}/hr
                    </p>
                  )}
                </div>

                <div className="mt-auto">
                  {claimed ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="w-4 h-4 text-green-500" />
                      {claimed.status === "approved" ? "You've been approved for this shift" : "Your claim is pending review"}
                    </div>
                  ) : spotsLeft > 0 ? (
                    <Button
                      onClick={() => handleClaim(shift.id)}
                      disabled={claiming === shift.id}
                      className="w-full"
                      size="sm"
                    >
                      {claiming === shift.id ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> : null}
                      Pick Up Shift
                    </Button>
                  ) : (
                    <p className="text-sm text-muted-foreground text-center">Shift is full</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export default StaffOpenShifts;
