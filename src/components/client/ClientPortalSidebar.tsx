import { useEffect, useState, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import {
  CalendarDays, ListChecks, ClipboardList, Receipt, FileText,
  Users, ThumbsUp, Clock, CheckCircle2, AlertTriangle, TrendingUp,
  Lightbulb, Star, LayoutGrid,
} from "lucide-react";
import { differenceInDays, format } from "date-fns";
import { cn } from "@/lib/utils";

interface SidebarStats {
  nextEvent: { name: string; date: string; daysAway: number } | null;
  pendingInvoices: number;
  pendingAmount: number;
  currency: string;
  unsignedAgreements: number;
  pendingForms: number;
  activeTodos: number;
  overdueTodos: number;
  completedTodos: number;
  totalGuests: number;
  confirmedGuests: number;
  declinedGuests: number;
  pendingGuests: number;
  pendingApprovals: number;
}

const EMPTY: SidebarStats = {
  nextEvent: null, pendingInvoices: 0, pendingAmount: 0, currency: "cad",
  unsignedAgreements: 0, pendingForms: 0, activeTodos: 0, overdueTodos: 0,
  completedTodos: 0, totalGuests: 0, confirmedGuests: 0, declinedGuests: 0,
  pendingGuests: 0, pendingApprovals: 0,
};

const ClientPortalSidebar = () => {
  const { clientId, clientIds, isPreview, loading: ctxLoading } = useClientPortal();
  const location = useLocation();
  const [stats, setStats] = useState<SidebarStats>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [seatingInfo, setSeatingInfo] = useState<{ planId: string; eventId: string } | null>(null);

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setLoading(false);
      return;
    }
    const fetchAll = async () => {
      // Get trip IDs
      const [{ data: primaryTrips }, { data: linkedRows }] = await Promise.all([
        supabase.from("trips").select("id, name, start_date, status").in("client_id", clientIds).order("start_date", { ascending: true }),
        supabase.from("trip_clients").select("trip_id").in("client_id", clientIds),
      ]);
      const tripMap = new Map<string, any>();
      (primaryTrips || []).forEach((t: any) => tripMap.set(t.id, t));
      const linkedIds = (linkedRows || []).map(r => r.trip_id);
      if (linkedIds.length > 0) {
        const { data } = await supabase.from("trips").select("id, name, start_date, status").in("id", linkedIds);
        (data || []).forEach((t: any) => { if (!tripMap.has(t.id)) tripMap.set(t.id, t); });
      }
      const tripIds = Array.from(tripMap.keys());
      const allTrips = Array.from(tripMap.values());

      // Next upcoming event
      const now = new Date();
      const upcoming = allTrips
        .filter(t => t.start_date && new Date(t.start_date) >= now && t.status === "booked")
        .sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime());
      const nextEvent = upcoming[0] ? {
        name: upcoming[0].name,
        date: upcoming[0].start_date,
        daysAway: differenceInDays(new Date(upcoming[0].start_date), now),
      } : null;

      // Parallel fetches
      const [paymentsRes, agreementsRes, todosRes, guestsRes] = await Promise.all([
        supabase.from("payments").select("id, amount, currency, status").in("client_id", clientIds).eq("status", "pending"),
        tripIds.length > 0
          ? (supabase.from("agreements" as any) as any).select("id, status").in("trip_id", tripIds).eq("status", "sent")
          : Promise.resolve({ data: [] }),
        tripIds.length > 0
          ? supabase.from("event_todos").select("id, status, due_date, assigned_client_id").in("trip_id", tripIds)
          : Promise.resolve({ data: [] }),
        tripIds.length > 0
          ? supabase.from("event_guests").select("id, status").in("event_id", tripIds)
          : Promise.resolve({ data: [] }),
      ]);

      const pendingPayments = paymentsRes.data || [];
      const pendingAmount = pendingPayments.reduce((sum: number, p: any) => sum + Number(p.amount), 0);

      const todos = todosRes.data || [];
      const activeTodos = todos.filter((t: any) => t.status !== "done").length;
      const overdueTodos = todos.filter((t: any) => t.status !== "done" && t.due_date && new Date(t.due_date + "T23:59:59") < now).length;
      const completedTodos = todos.filter((t: any) => t.status === "done").length;

      const guests = guestsRes.data || [];
      const confirmedGuests = guests.filter((g: any) => g.status === "confirmed").length;
      const declinedGuests = guests.filter((g: any) => g.status === "declined").length;
      const pendingGuests = guests.filter((g: any) => g.status === "pending" || g.status === "invited").length;

      // Forms check
      let pendingForms = 0;
      if (tripIds.length > 0) {
        const { data: tf } = await (supabase.from("trip_forms" as any) as any).select("form_id").in("trip_id", tripIds);
        if (tf && tf.length > 0) {
          const formIds = tf.map((t: any) => t.form_id);
          const { data: subs } = await supabase.from("form_submissions").select("form_id").in("client_id", clientIds).in("form_id", formIds);
          const submittedIds = new Set((subs || []).map((s: any) => s.form_id));
          pendingForms = formIds.filter((id: string) => !submittedIds.has(id)).length;
        }
      }

      setStats({
        nextEvent,
        pendingInvoices: pendingPayments.length,
        pendingAmount,
        currency: pendingPayments[0]?.currency || "cad",
        unsignedAgreements: (agreementsRes.data || []).length,
        pendingForms,
        activeTodos,
        overdueTodos,
        completedTodos,
        totalGuests: guests.length,
        confirmedGuests,
        declinedGuests,
        pendingGuests,
        pendingApprovals: 0,
      });

      // Check for seating plan
      if (tripIds.length > 0) {
        const { data: sp } = await (supabase
          .from("seating_plans" as any)
          .select("id, trip_id")
          .in("trip_id", tripIds)
          .limit(1) as any);
        if (sp?.[0]) {
          setSeatingInfo({ planId: sp[0].id, eventId: sp[0].trip_id });
        }
      }

      setLoading(false);
    };
    fetchAll();
  }, [clientIds, ctxLoading]);

  const currentTab = useMemo(() => {
    const path = location.pathname;
    if (path === "/portal" || path === "/portal/") return "events";
    if (path.includes("/todos")) return "todos";
    if (path.includes("/forms")) return "forms";
    if (path.includes("/invoices")) return "invoices";
    if (path.includes("/agreements")) return "agreements";
    if (path.includes("/guests")) return "guests";
    if (path.includes("/approvals")) return "approvals";
    if (path.includes("/wedding-website")) return "website";
    return "events";
  }, [location.pathname]);

  // Don't show on wedding website tab
  if (currentTab === "website") return null;
  if (loading) return null;

  const StatRow = ({ icon: Icon, label, value, accent = false }: { icon: any; label: string; value: string | number; accent?: boolean }) => (
    <div className="flex items-center justify-between py-2">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Icon className="w-3.5 h-3.5" /> {label}
      </div>
      <span className={cn("text-sm font-semibold", accent ? "text-primary" : "text-foreground")}>{value}</span>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Event Countdown — always show if there's an upcoming event */}
      {stats.nextEvent && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <CalendarDays className="w-4 h-4 text-primary" />
            </div>
            <h3 className="text-sm font-semibold text-foreground">Upcoming Event</h3>
          </div>
          <p className="text-sm font-medium text-foreground truncate">{stats.nextEvent.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {format(new Date(stats.nextEvent.date + "T00:00:00"), "MMMM d, yyyy")}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <div className="flex-1 bg-muted rounded-full h-2 overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all"
                style={{ width: `${Math.max(5, Math.min(100, 100 - stats.nextEvent.daysAway))}%` }}
              />
            </div>
            <span className="text-xs font-bold text-primary whitespace-nowrap">
              {stats.nextEvent.daysAway === 0 ? "Today!" :
               stats.nextEvent.daysAway === 1 ? "Tomorrow!" :
               `${stats.nextEvent.daysAway} days`}
            </span>
          </div>
        </div>
      )}

      {/* Tab-specific content */}
      {currentTab === "events" && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" /> At a Glance
          </h3>
          <div className="divide-y divide-border">
            <StatRow icon={ListChecks} label="Active tasks" value={stats.activeTodos} />
            {stats.overdueTodos > 0 && <StatRow icon={AlertTriangle} label="Overdue tasks" value={stats.overdueTodos} accent />}
            <StatRow icon={Receipt} label="Pending invoices" value={stats.pendingInvoices} />
            <StatRow icon={FileText} label="Needs signature" value={stats.unsignedAgreements} />
            <StatRow icon={ClipboardList} label="Pending forms" value={stats.pendingForms} />
          </div>
        </div>
      )}

      {currentTab === "todos" && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-primary" /> Task Summary
          </h3>
          <div className="divide-y divide-border">
            <StatRow icon={Clock} label="Active" value={stats.activeTodos} />
            {stats.overdueTodos > 0 && <StatRow icon={AlertTriangle} label="Overdue" value={stats.overdueTodos} accent />}
            <StatRow icon={CheckCircle2} label="Completed" value={stats.completedTodos} />
          </div>
          {stats.activeTodos + stats.completedTodos > 0 && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>Progress</span>
                <span className="font-semibold text-foreground">
                  {Math.round((stats.completedTodos / (stats.activeTodos + stats.completedTodos)) * 100)}%
                </span>
              </div>
              <div className="bg-muted rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all"
                  style={{ width: `${(stats.completedTodos / (stats.activeTodos + stats.completedTodos)) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {currentTab === "forms" && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-primary" /> Forms Overview
          </h3>
          <div className="divide-y divide-border">
            <StatRow icon={AlertTriangle} label="Needs attention" value={stats.pendingForms} accent={stats.pendingForms > 0} />
          </div>
          <div className="mt-4 p-3 rounded-xl bg-muted/50 border border-border">
            <div className="flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground">
                Complete your forms as soon as possible so your planner can begin preparing everything for your event.
              </p>
            </div>
          </div>
        </div>
      )}

      {currentTab === "invoices" && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-primary" /> Payment Summary
          </h3>
          {stats.pendingInvoices > 0 ? (
            <>
              <div className="text-center py-3">
                <p className="text-2xl font-bold text-foreground">
                  {new Intl.NumberFormat("en", { style: "currency", currency: stats.currency }).format(stats.pendingAmount)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats.pendingInvoices} invoice{stats.pendingInvoices !== 1 ? "s" : ""} outstanding
                </p>
              </div>
              <div className="mt-2 p-3 rounded-xl bg-accent/5 border border-accent/20">
                <p className="text-xs text-accent flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Keep your payments on track to avoid delays.
                </p>
              </div>
            </>
          ) : (
            <div className="text-center py-4">
              <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">All paid up!</p>
            </div>
          )}
        </div>
      )}

      {currentTab === "agreements" && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" /> Agreements
          </h3>
          {stats.unsignedAgreements > 0 ? (
            <div className="p-3 rounded-xl bg-accent/5 border border-accent/20">
              <p className="text-sm font-medium text-foreground">
                {stats.unsignedAgreements} agreement{stats.unsignedAgreements !== 1 ? "s" : ""} awaiting your signature
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Review and sign to keep things moving.
              </p>
            </div>
          ) : (
            <div className="text-center py-4">
              <CheckCircle2 className="w-8 h-8 text-green-500 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">All agreements signed!</p>
            </div>
          )}
          <div className="mt-4 p-3 rounded-xl bg-muted/50 border border-border">
            <div className="flex items-start gap-2">
              <Lightbulb className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground">
                Your electronic signature is legally binding. You can type or draw your signature.
              </p>
            </div>
          </div>
        </div>
      )}

      {currentTab === "guests" && stats.totalGuests > 0 && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" /> RSVP Summary
          </h3>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {[
              { label: "Confirmed", value: stats.confirmedGuests, color: "text-green-600 bg-green-500/10" },
              { label: "Pending", value: stats.pendingGuests, color: "text-accent bg-accent/10" },
              { label: "Declined", value: stats.declinedGuests, color: "text-destructive bg-destructive/10" },
            ].map(item => (
              <div key={item.label} className={cn("rounded-xl p-3 text-center", item.color)}>
                <p className="text-lg font-bold">{item.value}</p>
                <p className="text-[10px] font-semibold tracking-wide uppercase">{item.label}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total guests</span>
            <span className="font-semibold text-foreground">{stats.totalGuests}</span>
          </div>
        </div>
      )}

      {currentTab === "guests" && seatingInfo && (
        <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center">
              <LayoutGrid className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Seating Chart</h3>
              <p className="text-[11px] text-muted-foreground">Drag & drop guests to seats</p>
            </div>
          </div>
          <Link
            to={`/portal/events/${seatingInfo.eventId}/floor-plan/${seatingInfo.planId}${isPreview ? `?preview=true&clientId=${clientId}` : ""}`}
            className="flex items-center justify-center gap-2 w-full rounded-xl bg-primary text-primary-foreground py-2.5 text-sm font-semibold hover:bg-primary/90 transition-colors"
          >
            <LayoutGrid className="w-4 h-4" />
            View Seating Chart
          </Link>
        </div>
      )}

      {currentTab === "approvals" && (
        <div className="rounded-2xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <ThumbsUp className="w-4 h-4 text-primary" /> Design Approvals
          </h3>
          <div className="p-3 rounded-xl bg-muted/50 border border-border">
            <div className="flex items-start gap-2">
              <Star className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground">
                Your planner shares design proofs here for your review. Leave comments and approve or request changes.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientPortalSidebar;
