import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, Search, CalendarDays, Users, Plus } from "lucide-react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import UpgradeGate from "@/components/admin/UpgradeGate";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import StaffStatCards from "@/components/admin/staff/StaffStatCards";
import StaffRosterTable, { type StaffRow } from "@/components/admin/staff/StaffRosterTable";
import StaffScheduleCalendar from "@/components/admin/staff/StaffScheduleCalendar";
import StaffMemberDialog, { type StaffMember } from "@/components/admin/staff/StaffMemberDialog";
import StaffShiftDialog, { type StaffShift } from "@/components/admin/staff/StaffShiftDialog";
import OpenShiftsPanel, { type OpenShift } from "@/components/admin/staff/OpenShiftsPanel";

const AdminStaff = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [shifts, setShifts] = useState<StaffShift[]>([]);
  const [trips, setTrips] = useState<{ id: string; name: string }[]>([]);
  const [openShifts, setOpenShifts] = useState<OpenShift[]>([]);

  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [shiftDialogOpen, setShiftDialogOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Partial<StaffShift> | null>(null);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);
    const { data: fetchedOrgId } = await supabase.rpc("get_user_org_id");
    if (!fetchedOrgId) { setLoading(false); return; }
    setOrgId(fetchedOrgId);

    const sb: any = supabase;
    const [membersRes, shiftsRes, tripsRes, openShiftsRes] = await Promise.all([
      sb.from("staff_members").select("*").eq("org_id", fetchedOrgId).order("name"),
      sb.from("staff_shifts").select("*").eq("org_id", fetchedOrgId).order("shift_date"),
      sb.from("trips").select("id, name").eq("org_id", fetchedOrgId).order("start_date", { ascending: false }),
      sb.from("open_shifts").select("*").eq("org_id", fetchedOrgId).order("shift_date", { ascending: true }),
    ]);

    setMembers(membersRes.data || []);
    setShifts(shiftsRes.data || []);
    setTrips(tripsRes.data || []);

    // Open shifts + claims (kept from legacy)
    const shiftIds = (openShiftsRes.data || []).map((s: any) => s.id);
    let claims: any[] = [];
    let claimProfiles: any[] = [];
    if (shiftIds.length > 0) {
      const { data: claimData } = await sb.from("shift_claims").select("shift_id, user_id, status").in("shift_id", shiftIds);
      claims = claimData || [];
      const uids = [...new Set(claims.map(c => c.user_id))];
      if (uids.length) {
        const { data: pData } = await supabase.from("profiles").select("id, full_name, email").in("id", uids);
        claimProfiles = pData || [];
      }
    }
    setOpenShifts((openShiftsRes.data || []).map((s: any) => ({
      id: s.id, title: s.title, description: s.description, shift_date: s.shift_date,
      start_time: s.start_time, end_time: s.end_time,
      hourly_rate: s.hourly_rate != null ? Number(s.hourly_rate) : null,
      slots_available: s.slots_available, slots_filled: s.slots_filled,
      status: s.status, trip_id: s.trip_id,
      claims: claims.filter(c => c.shift_id === s.id).map(c => {
        const p = claimProfiles.find(pr => pr.id === c.user_id);
        return { user_id: c.user_id, name: p?.full_name || p?.email || "Unknown", status: c.status };
      }),
    })));

    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user]);

  // Enriched roster rows
  const rosterRows: StaffRow[] = useMemo(() => {
    return members.map(m => {
      const memberShifts = shifts.filter(s => s.staff_member_id === m.id);
      let hours = 0;
      for (const s of memberShifts) {
        if (s.start_time && s.end_time) {
          const [sh, sm] = s.start_time.split(":").map(Number);
          const [eh, em] = s.end_time.split(":").map(Number);
          hours += Math.max(0, (eh * 60 + em - sh * 60 - sm) / 60);
        }
      }
      return { ...m, shift_count: memberShifts.length, total_hours: hours };
    });
  }, [members, shifts]);

  const stats = useMemo(() => {
    const totalHours = rosterRows.reduce((s, r) => s + r.total_hours, 0);
    const activeStaff = rosterRows.filter(r => r.shift_count > 0).length;
    const utilization = rosterRows.length ? Math.round((activeStaff / rosterRows.length) * 100) : 0;
    const laborCost = rosterRows.reduce((s, r) => s + r.total_hours * (r.hourly_rate || 0), 0);
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = shifts.filter(s => s.shift_date >= today).length;
    return {
      totalHoursScheduled: totalHours,
      utilizationPercent: utilization,
      projectedLaborCost: laborCost,
      upcomingShifts: upcoming,
      openShifts: openShifts.filter(s => s.status === "open").length,
      totalStaff: rosterRows.length,
    };
  }, [rosterRows, shifts, openShifts]);

  const filteredRows = rosterRows.filter(m => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return m.name.toLowerCase().includes(q)
      || (m.email?.toLowerCase().includes(q))
      || (m.position?.toLowerCase().includes(q));
  });

  const openNewMember = () => { setEditingMember(null); setMemberDialogOpen(true); };
  const openEditMember = (m: StaffMember) => { setEditingMember(m); setMemberDialogOpen(true); };
  const openNewShift = (init: Partial<StaffShift>) => { setEditingShift(init); setShiftDialogOpen(true); };
  const openEditShift = (s: StaffShift) => { setEditingShift(s); setShiftDialogOpen(true); };

  return (
    <UpgradeGate minTier="package_three" featureName="Staff Management">
      <>
        <Helmet>
          <title>Staff | EventQuo</title>
          <meta name="robots" content="noindex" />
        </Helmet>

        <AdminPageHeader title="Your Staff" icon={Users}>
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Search staff…" value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Button onClick={openNewMember} size="sm" className="gap-1.5">
              <Plus className="w-4 h-4" /> Add staff
            </Button>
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

              <TabsContent value="schedule" className="space-y-6">
                <StaffScheduleCalendar
                  members={members}
                  shifts={shifts}
                  trips={trips}
                  onEditShift={openEditShift}
                  onNewShift={openNewShift}
                  onRefresh={fetchData}
                />
                {orgId && (
                  <OpenShiftsPanel shifts={openShifts} orgId={orgId} onRefresh={fetchData} />
                )}
              </TabsContent>

              <TabsContent value="roster">
                <StaffRosterTable members={filteredRows} onEdit={openEditMember} onRefresh={fetchData} />
              </TabsContent>
            </Tabs>
          </>
        )}

        {orgId && (
          <>
            <StaffMemberDialog
              open={memberDialogOpen}
              onOpenChange={setMemberDialogOpen}
              orgId={orgId}
              member={editingMember}
              onSaved={fetchData}
            />
            <StaffShiftDialog
              open={shiftDialogOpen}
              onOpenChange={setShiftDialogOpen}
              orgId={orgId}
              members={members}
              trips={trips}
              shift={editingShift}
              onSaved={fetchData}
            />
          </>
        )}
      </>
    </UpgradeGate>
  );
};

export default AdminStaff;
