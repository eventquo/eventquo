import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, Users, CalendarCheck, Clock, MapPin, Search, UserPlus, Trash2, Eye } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import UpgradeGate from "@/components/admin/UpgradeGate";

interface StaffMember {
  user_id: string;
  email: string;
  name: string | null;
}

interface Assignment {
  id: string;
  block_id: string;
  block_title: string;
  block_start_time: string | null;
  block_item_date: string | null;
  trip_id: string;
  trip_name: string;
  trip_destination: string | null;
  trip_start_date: string | null;
  trip_end_date: string | null;
}

const AdminStaff = () => {
  const { user } = useAuth();
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [assignments, setAssignments] = useState<Record<string, Assignment[]>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedStaff, setExpandedStaff] = useState<Set<string>>(new Set());

  const fetchData = async () => {
    if (!user) return;

    const { data: orgId } = await supabase.rpc("get_user_org_id");
    if (!orgId) { setLoading(false); return; }

    // Get staff roles in this org
    const { data: staffRoles } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("org_id", orgId)
      .eq("role", "staff" as any);

    if (!staffRoles || staffRoles.length === 0) {
      setStaffMembers([]);
      setAssignments({});
      setLoading(false);
      return;
    }

    const userIds = staffRoles.map(r => r.user_id);

    // Get profiles
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, email, full_name, first_name, last_name")
      .in("id", userIds);

    const members: StaffMember[] = (profiles || []).map(p => ({
      user_id: p.id,
      email: p.email || "Unknown",
      name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || null,
    }));
    setStaffMembers(members);

    // Get all staff assignments for these users
    const { data: allAssignments } = await (supabase
      .from("staff_assignments" as any)
      .select("id, block_id, user_id")
      .in("user_id", userIds) as any);

    if (!allAssignments || allAssignments.length === 0) {
      setAssignments({});
      setLoading(false);
      return;
    }

    const blockIds = [...new Set(allAssignments.map((a: any) => a.block_id))];

    // Get blocks with trip info
    const { data: blocks } = await (supabase
      .from("itinerary_blocks" as any)
      .select("id, title, start_time, item_date, trip_id")
      .in("id", blockIds) as any);

    const tripIds = [...new Set((blocks || []).map((b: any) => b.trip_id))];

    const { data: trips } = await supabase
      .from("trips")
      .select("id, name, destination, start_date, end_date")
      .in("id", tripIds as string[]);

    // Build assignment map per user
    const assignmentMap: Record<string, Assignment[]> = {};
    for (const a of allAssignments) {
      const block = (blocks || []).find((b: any) => b.id === a.block_id);
      const trip = (trips || []).find((t: any) => t.id === block?.trip_id);
      if (!block || !trip) continue;

      if (!assignmentMap[a.user_id]) assignmentMap[a.user_id] = [];
      assignmentMap[a.user_id].push({
        id: a.id,
        block_id: a.block_id,
        block_title: block.title,
        block_start_time: block.start_time,
        block_item_date: block.item_date,
        trip_id: trip.id,
        trip_name: trip.name,
        trip_destination: trip.destination,
        trip_start_date: trip.start_date,
        trip_end_date: trip.end_date,
      });
    }
    setAssignments(assignmentMap);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user]);

  const removeAssignment = async (assignmentId: string) => {
    await (supabase.from("staff_assignments" as any) as any).delete().eq("id", assignmentId);
    toast.success("Assignment removed");
    fetchData();
  };

  const removeStaffMember = async (userId: string) => {
    if (!window.confirm("Remove this staff member from your organization? This will also remove all their assignments.")) return;

    // Delete assignments
    const userAssignments = assignments[userId] || [];
    for (const a of userAssignments) {
      await (supabase.from("staff_assignments" as any) as any).delete().eq("id", a.id);
    }

    // Delete user role
    const { data: orgId } = await supabase.rpc("get_user_org_id");
    if (orgId) {
      await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "staff" as any).eq("org_id", orgId);
    }

    toast.success("Staff member removed");
    fetchData();
  };

  const toggleExpand = (userId: string) => {
    setExpandedStaff(prev => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId); else next.add(userId);
      return next;
    });
  };

  const filteredMembers = staffMembers.filter(m => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (m.name?.toLowerCase().includes(q)) || m.email.toLowerCase().includes(q);
  });

  return (
    <UpgradeGate minTier="package_three" featureName="Staff Management">
    <>
      <Helmet>
        <title>Staff | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-medium text-foreground">Staff</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your staff members and view their event assignments.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search staff…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
          <Users className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">
            {staffMembers.length === 0 ? "No staff members yet." : "No staff matching your search."}
          </p>
          {staffMembers.length === 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              Invite staff members from Settings → Team to get started.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMembers.map(member => {
            const memberAssignments = assignments[member.user_id] || [];
            const isExpanded = expandedStaff.has(member.user_id);
            // Group assignments by trip
            const tripGroups = new Map<string, Assignment[]>();
            for (const a of memberAssignments) {
              if (!tripGroups.has(a.trip_id)) tripGroups.set(a.trip_id, []);
              tripGroups.get(a.trip_id)!.push(a);
            }

            return (
              <div key={member.user_id} className="bg-card border border-border rounded-xl overflow-hidden relative">
                {/* Staff Header */}
                <div className="w-full px-5 py-4 flex items-center gap-4">
                  <button
                    onClick={() => toggleExpand(member.user_id)}
                    className="flex items-center gap-4 flex-1 min-w-0 text-left hover:opacity-80 transition-opacity"
                  >
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <UserPlus className="w-5 h-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {member.name || member.email}
                      </p>
                      {member.name && (
                        <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                      )}
                    </div>
                    <Badge variant="secondary" className="text-[10px] shrink-0 hidden sm:inline-flex">
                      {memberAssignments.length} assignment{memberAssignments.length !== 1 ? "s" : ""}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] shrink-0 hidden sm:inline-flex">
                      {tripGroups.size} event{tripGroups.size !== 1 ? "s" : ""}
                    </Badge>
                  </button>
                  <Link
                    to={`/admin/staff/preview?user=${member.user_id}&name=${encodeURIComponent(member.name || member.email)}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-input bg-background text-xs font-medium hover:bg-accent hover:text-accent-foreground transition-colors shrink-0"
                    title="Preview as this staff member"
                  >
                    <Eye className="w-3.5 h-3.5" /> Preview
                  </Link>
                </div>

                {/* Expanded view */}
                {isExpanded && (
                  <div className="border-t border-border">
                    {memberAssignments.length === 0 ? (
                      <div className="px-5 py-6 text-center">
                        <p className="text-sm text-muted-foreground">No assignments yet. Assign this staff member to time blocks on event pages.</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {Array.from(tripGroups.entries()).map(([tripId, tripAssignments]) => {
                          const trip = tripAssignments[0];
                          return (
                            <div key={tripId} className="px-5 py-3">
                              <div className="flex items-center gap-2 mb-2">
                                <CalendarCheck className="w-3.5 h-3.5 text-accent" />
                                <span className="text-sm font-medium text-foreground">{trip.trip_name}</span>
                                {trip.trip_destination && (
                                  <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                                    <MapPin className="w-3 h-3" /> {trip.trip_destination}
                                  </span>
                                )}
                                {trip.trip_start_date && (
                                  <span className="text-xs text-muted-foreground">
                                    {new Date(trip.trip_start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                  </span>
                                )}
                              </div>
                              <div className="ml-5 space-y-1">
                                {tripAssignments.map(a => (
                                  <div key={a.id} className="flex items-center justify-between group">
                                    <div className="flex items-center gap-2 text-sm text-foreground">
                                      <Clock className="w-3 h-3 text-muted-foreground" />
                                      {a.block_title}
                                      {a.block_start_time && (
                                        <span className="text-[11px] font-mono text-muted-foreground">{a.block_start_time.slice(0, 5)}</span>
                                      )}
                                      {a.block_item_date && (
                                        <span className="text-[11px] text-muted-foreground">
                                          {new Date(a.block_item_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      onClick={() => removeAssignment(a.id)}
                                      className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-1"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div className="px-5 py-3 border-t border-border bg-muted/20">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
                        onClick={() => removeStaffMember(member.user_id)}
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Remove Staff Member
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
    </UpgradeGate>
  );
};

export default AdminStaff;
