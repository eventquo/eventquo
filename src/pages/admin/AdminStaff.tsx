import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, Search, CalendarDays, Users } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Input } from "@/components/ui/input";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StaffStatCards from "@/components/admin/staff/StaffStatCards";
import StaffRosterTable, { type StaffRow } from "@/components/admin/staff/StaffRosterTable";
import StaffScheduleView, { type ScheduleBlock } from "@/components/admin/staff/StaffScheduleView";
import OpenShiftsPanel, { type OpenShift } from "@/components/admin/staff/OpenShiftsPanel";

const AdminStaff = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [staffRows, setStaffRows] = useState<StaffRow[]>([]);
  const [scheduleBlocks, setScheduleBlocks] = useState<ScheduleBlock[]>([]);
  const [openShifts, setOpenShifts] = useState<OpenShift[]>([]);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);

    const { data: fetchedOrgId } = await supabase.rpc("get_user_org_id");
    if (!fetchedOrgId) { setLoading(false); return; }
    setOrgId(fetchedOrgId);

    // 1. Staff roles
    const { data: staffRoles } = await supabase
      .from("user_roles")
      .select("user_id")
      .eq("org_id", fetchedOrgId)
      .eq("role", "staff" as any);

    const userIds = (staffRoles || []).map(r => r.user_id);

    if (userIds.length === 0) {
      setStaffRows([]);
      setScheduleBlocks([]);
      setLoading(false);
      return;
    }

    // 2. Profiles + staff profiles in parallel
    const [profilesRes, staffProfilesRes, assignmentsRes, openShiftsRes] = await Promise.all([
      supabase.from("profiles").select("id, email, full_name, first_name, last_name").in("id", userIds),
      (supabase.from("staff_profiles" as any) as any).select("id, user_id, position, hourly_rate, phone, availability_notes").eq("org_id", fetchedOrgId),
      (supabase.from("staff_assignments" as any).select("id, block_id, user_id").in("user_id", userIds) as any),
      (supabase.from("open_shifts" as any) as any).select("*").eq("org_id", fetchedOrgId).order("shift_date", { ascending: true }),
    ]);

    const profiles = profilesRes.data || [];
    const staffProfiles = staffProfilesRes.data || [];
    const allAssignments = assignmentsRes.data || [];

    // 3. Get block + trip info for assignments
    const blockIds = [...new Set(allAssignments.map((a: any) => a.block_id))];
    let blocks: any[] = [];
    let trips: any[] = [];

    if (blockIds.length > 0) {
      const { data: blockData } = await (supabase
        .from("itinerary_blocks" as any)
        .select("id, title, start_time, end_time, item_date, trip_id")
        .in("id", blockIds) as any);
      blocks = blockData || [];

      const tripIds = [...new Set(blocks.map((b: any) => b.trip_id))];
      if (tripIds.length > 0) {
        const { data: tripData } = await supabase
          .from("trips")
          .select("id, name, destination, start_date, end_date")
          .in("id", tripIds as string[]);
        trips = tripData || [];
      }
    }

    // Build staff rows
    const rows: StaffRow[] = profiles.map((p) => {
      const sp = staffProfiles.find((s: any) => s.user_id === p.id);
      const memberAssignments = allAssignments.filter((a: any) => a.user_id === p.id);
      const tripSet = new Set<string>();
      let totalHours = 0;

      for (const a of memberAssignments) {
        const block = blocks.find((b: any) => b.id === a.block_id);
        if (block) {
          tripSet.add(block.trip_id);
          // Calculate hours from block start/end time
          if (block.start_time && block.end_time) {
            const [sh, sm] = block.start_time.split(":").map(Number);
            const [eh, em] = block.end_time.split(":").map(Number);
            totalHours += Math.max(0, (eh * 60 + em - sh * 60 - sm) / 60);
          }
        }
      }

      return {
        user_id: p.id,
        email: p.email || "Unknown",
        name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || null,
        position: sp?.position || null,
        hourly_rate: sp?.hourly_rate != null ? Number(sp.hourly_rate) : null,
        phone: sp?.phone || null,
        availability_notes: sp?.availability_notes || null,
        profile_id: sp?.id || null,
        assignment_count: memberAssignments.length,
        event_count: tripSet.size,
        total_hours: totalHours,
      };
    });
    setStaffRows(rows);

    // Build schedule blocks
    const schedule: ScheduleBlock[] = allAssignments.map((a: any) => {
      const block = blocks.find((b: any) => b.id === a.block_id);
      const trip = block ? trips.find((t: any) => t.id === block.trip_id) : null;
      const profile = profiles.find((p) => p.id === a.user_id);
      return {
        assignmentId: a.id,
        blockId: a.block_id,
        blockTitle: block?.title || "Unknown Block",
        blockStartTime: block?.start_time || null,
        blockItemDate: block?.item_date || null,
        tripId: trip?.id || "",
        tripName: trip?.name || "Unknown Event",
        tripDestination: trip?.destination || null,
        staffName: profile?.full_name || [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || profile?.email || "Unknown",
        staffUserId: a.user_id,
      };
    }).filter((s: ScheduleBlock) => s.tripId);
    setScheduleBlocks(schedule);

    // Process open shifts with claims
    const shiftIds = (openShiftsRes.data || []).map((s: any) => s.id);
    let claims: any[] = [];
    if (shiftIds.length > 0) {
      const { data: claimData } = await (supabase.from("shift_claims" as any) as any)
        .select("shift_id, user_id, status")
        .in("shift_id", shiftIds);
      claims = claimData || [];
    }

    const processedShifts: OpenShift[] = (openShiftsRes.data || []).map((s: any) => {
      const shiftClaims = claims
        .filter((c: any) => c.shift_id === s.id)
        .map((c: any) => {
          const p = profiles.find((pr) => pr.id === c.user_id);
          return {
            user_id: c.user_id,
            name: p?.full_name || p?.email || "Unknown",
            status: c.status,
          };
        });

      return {
        id: s.id,
        title: s.title,
        description: s.description,
        shift_date: s.shift_date,
        start_time: s.start_time,
        end_time: s.end_time,
        hourly_rate: s.hourly_rate != null ? Number(s.hourly_rate) : null,
        slots_available: s.slots_available,
        slots_filled: s.slots_filled,
        status: s.status,
        trip_id: s.trip_id,
        claims: shiftClaims,
      };
    });
    setOpenShifts(processedShifts);

    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user]);

  // Compute stats
  const stats = useMemo(() => {
    const totalHours = staffRows.reduce((sum, r) => sum + r.total_hours, 0);
    const staffWithAssignments = staffRows.filter(r => r.assignment_count > 0).length;
    const utilization = staffRows.length > 0 ? Math.round((staffWithAssignments / staffRows.length) * 100) : 0;
    const laborCost = staffRows.reduce((sum, r) => sum + (r.total_hours * (r.hourly_rate || 0)), 0);
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = scheduleBlocks.filter(b => b.blockItemDate && b.blockItemDate >= today).length;
    const openCount = openShifts.filter(s => s.status === "open").length;

    return {
      totalHoursScheduled: totalHours,
      utilizationPercent: utilization,
      projectedLaborCost: laborCost,
      upcomingShifts: upcoming,
      openShifts: openCount,
      totalStaff: staffRows.length,
    };
  }, [staffRows, scheduleBlocks, openShifts]);

  // Filter
  const filteredRows = staffRows.filter(m => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (m.name?.toLowerCase().includes(q)) || m.email.toLowerCase().includes(q) || (m.position?.toLowerCase().includes(q));
  });

  return (
    <UpgradeGate minTier="package_three" featureName="Staff Management">
      <>
        <Helmet>
          <title>Staff | EventQuo</title>
          <meta name="robots" content="noindex" />
        </Helmet>

        <AdminPageHeader title="Your Staff List" icon={Users}>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search staff…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </AdminPageHeader>

        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <StaffStatCards stats={stats} />

            <Tabs defaultValue="schedule" className="space-y-4">
              <TabsList>
                <TabsTrigger value="schedule" className="gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5" /> Schedule
                </TabsTrigger>
                <TabsTrigger value="roster" className="gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Roster
                </TabsTrigger>
              </TabsList>

              <TabsContent value="schedule">
                <div className="grid lg:grid-cols-[1fr_380px] gap-6">
                  <StaffScheduleView blocks={scheduleBlocks} />
                  {orgId && (
                    <OpenShiftsPanel shifts={openShifts} orgId={orgId} onRefresh={fetchData} />
                  )}
                </div>
              </TabsContent>

              <TabsContent value="roster">
                {orgId && (
                  <StaffRosterTable members={filteredRows} orgId={orgId} onRefresh={fetchData} />
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </>
    </UpgradeGate>
  );
};

export default AdminStaff;
