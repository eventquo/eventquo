import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Users, CalendarCheck, Building2, CreditCard, ArrowRight, Calendar, TrendingUp, Clock, DollarSign, Settings2, Pencil, Check, Plus, RotateCcw, Loader2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import UsageLimits from "@/components/admin/UsageLimits";
import OnboardingChecklist from "@/components/admin/OnboardingChecklist";
import SystemMemoBanner from "@/components/admin/SystemMemoBanner";
import PendingAgreementsBanner from "@/components/admin/PendingAgreementsBanner";
import TodosWidget from "@/components/admin/TodosWidget";
import EmailActivityWidget from "@/components/admin/EmailActivityWidget";
import ConversationsWidget from "@/components/admin/ConversationsWidget";
import AiRecapWidget from "@/components/admin/AiRecapWidget";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import CustomWidgetCard from "@/components/admin/CustomWidgetCard";
import DashboardEditableWidget from "@/components/admin/DashboardEditableWidget";
import DashboardAddWidgetSheet from "@/components/admin/DashboardAddWidgetSheet";
import { useDashboardLayout, type DashboardCardLayout } from "@/hooks/useDashboardLayout";
import { Button } from "@/components/ui/button";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from "@dnd-kit/sortable";

interface MonthlyEarning { month: string; amount: number; }

interface Stats {
  totalClients: number;
  leads: number;
  booked: number;
  current: number;
  totalEvents: number;
  activeEvents: number;
  totalVendors: number;
  pendingPayments: number;
  totalRevenue: number;
  monthlyEarnings: MonthlyEarning[];
  recentClients: { id: string; first_name: string; last_name: string; client_type: string; created_at: string; pipeline_stage_id?: string | null }[];
  upcomingEvents: { id: string; name: string; destination: string | null; start_date: string | null; status: string }[];
  pipelineStageCounts: { stageId: string | null; count: number }[];
  clientTypeCounts: Record<string, number>;
}

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [emailsSentToday, setEmailsSentToday] = useState(0);
  const [clientTypes, setClientTypes] = useState<{ key: string; label: string; color: string }[]>([]);
  const [pipelineStages, setPipelineStages] = useState<{ id: string; name: string; color: string }[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [showAddWidget, setShowAddWidget] = useState(false);
  const [firstName, setFirstName] = useState<string | null>(null);
  const { orgId, loading: orgLoading } = useOrgId();
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("first_name, full_name").eq("id", user.id).single().then(({ data }) => {
      if (data) setFirstName(data.first_name || data.full_name?.split(" ")[0] || null);
    });
  }, [user]);

  // Redirect to setup wizard if org hasn't completed it
  useEffect(() => {
    if (orgLoading || !orgId) return;
    const checkWizard = async () => {
      const { data } = await supabase
        .from("organizations")
        .select("wizard_completed_at")
        .eq("id", orgId)
        .maybeSingle();
      if (data && !data.wizard_completed_at) {
        navigate("/setup", { replace: true });
      }
    };
    checkWizard();
  }, [orgId, orgLoading, navigate]);

  const {
    layout, loaded, moveCard, setColSpan, setMobileColSpan, toggleVisibility,
    addCustomWidget, updateCustomWidget, removeCard, resetLayout,
  } = useDashboardLayout();

  const [editingWidgetCard, setEditingWidgetCard] = useState<DashboardCardLayout | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (orgLoading || !orgId) return;
    const fetchAllClients = async (): Promise<any[]> => {
      const pageSize = 1000;
      let from = 0;
      const all: any[] = [];
      while (true) {
        const { data, error } = await supabase
          .from("clients")
          .select("id, first_name, last_name, client_type, pipeline_stage_id, created_at")
          .eq("org_id", orgId)
          .order("created_at", { ascending: false })
          .range(from, from + pageSize - 1);
        if (error || !data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return all;
    };

    const fetchStats = async () => {
      const [
        clients,
        { data: trips },
        { data: vendors },
        { data: payments },
        { data: types },
        { data: stages },
      ] = await Promise.all([
        fetchAllClients(),
        supabase.from("trips").select("id, name, destination, start_date, status, client_id").eq("org_id", orgId).order("start_date", { ascending: true }),
        supabase.from("vendors").select("id").eq("org_id", orgId),
        supabase.from("payments").select("id, status, amount, created_at, clients!inner(org_id)").eq("clients.org_id", orgId),
        supabase.from("client_types").select("key, label, color, sort_order").eq("org_id", orgId).order("sort_order"),
        supabase.from("pipeline_stages").select("id, name, color, sort_order").eq("org_id", orgId).order("sort_order"),
      ]);

      if (stages && stages.length > 0) {
        setPipelineStages(stages.map((s: any) => ({ id: s.id, name: s.name, color: s.color })));
      }

      if (types && types.length > 0) {
        setClientTypes(types.map((t: any) => ({ key: t.key, label: t.label, color: t.color })));
      } else {
        setClientTypes([
          { key: "lead", label: "Lead", color: "#2a7c7c" },
          { key: "booked", label: "Booked", color: "#8b7355" },
          { key: "current", label: "Current", color: "#9ca3af" },
        ]);
      }

      const clientList = clients || [];
      const tripList = trips || [];
      const paymentList = payments || [];

      const paidPayments = paymentList.filter(p => p.status === "paid");
      const totalRevenue = paidPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);

      const monthlyMap = new window.Map<string, number>();
      const now2 = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now2.getFullYear(), now2.getMonth() - i, 1);
        const key = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        monthlyMap.set(key, 0);
      }
      for (const p of paidPayments) {
        const d = new Date(p.created_at);
        const key = d.toLocaleDateString("en-US", { month: "short", year: "2-digit" });
        if (monthlyMap.has(key)) monthlyMap.set(key, (monthlyMap.get(key) || 0) + Number(p.amount || 0));
      }
      // For Swequity10 org, merge in Stripe subscription revenue
      const SWEQUITY10_ORG_ID = "59a972be-c98e-43c2-bcb7-9f18d10e6bcc";
      if (orgId === SWEQUITY10_ORG_ID) {
        try {
          const { data: subData } = await supabase.functions.invoke("get-org-subscription-earnings");
          const subMonthly: { month: string; amount: number }[] = subData?.monthly || [];
          for (const sm of subMonthly) {
            if (monthlyMap.has(sm.month)) {
              monthlyMap.set(sm.month, (monthlyMap.get(sm.month) || 0) + Number(sm.amount || 0));
            }
          }
        } catch (e) {
          console.error("[Dashboard] Failed to fetch subscription earnings", e);
        }
      }
      const monthlyEarnings = Array.from(monthlyMap.entries()).map(([month, amount]) => ({ month, amount }));

      // Compute pipeline stage counts
      const stageCounts = new Map<string | null, number>();
      for (const c of clientList) {
        const sid = (c as any).pipeline_stage_id || null;
        stageCounts.set(sid, (stageCounts.get(sid) || 0) + 1);
      }
      const pipelineStageCounts = Array.from(stageCounts.entries()).map(([stageId, count]) => ({ stageId, count }));

      // Compute client type counts
      const ctCounts: Record<string, number> = {};
      for (const c of clientList) {
        ctCounts[c.client_type] = (ctCounts[c.client_type] || 0) + 1;
      }

      setStats({
        totalClients: clientList.length,
        leads: clientList.filter(c => c.client_type === "lead").length,
        booked: clientList.filter(c => c.client_type === "booked").length,
        current: clientList.filter(c => c.client_type === "current").length,
        totalEvents: tripList.length,
        activeEvents: tripList.filter(t => ["draft", "published", "editing", "inquiry", "booking", "booked"].includes(t.status)).length,
        totalVendors: (vendors || []).length,
        pendingPayments: paymentList.filter(p => p.status === "pending").length,
        totalRevenue,
        monthlyEarnings,
        pipelineStageCounts,
        clientTypeCounts: ctCounts,
        recentClients: clientList.slice(0, 5),
        upcomingEvents: tripList
          .filter(t => t.start_date && new Date(t.start_date) >= new Date())
          .slice(0, 5),
      });
      
      const todayStart = new Date();
      todayStart.setUTCHours(0, 0, 0, 0);
      const { count: emailCount } = await supabase
        .from("emails")
        .select("id", { count: "exact", head: true })
        .eq("direction", "outbound")
        .gte("sent_at", todayStart.toISOString());
      setEmailsSentToday(emailCount || 0);
      
      setLoading(false);
    };
    fetchStats();
  }, [orgId, orgLoading]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const visibleCards = layout.filter(c => isEditing ? true : c.visible);
    const oldIndex = visibleCards.findIndex(c => c.key === active.id);
    const newIndex = visibleCards.findIndex(c => c.key === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      moveCard(oldIndex, newIndex);
    }
  }, [layout, isEditing, moveCard]);

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  if (!stats) return null;

  const statCards = [
    { label: "Total Revenue", value: `$${stats.totalRevenue.toLocaleString()}`, icon: DollarSign, to: "/admin/payments", iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
    { label: "Total Contacts", value: stats.totalClients, icon: Users, to: "/admin/clients", iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
    { label: "Active Events", value: stats.activeEvents, icon: CalendarCheck, to: "/admin/events", iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { label: "Pending Payments", value: stats.pendingPayments, icon: CreditCard, to: "/admin/payments", iconBg: "bg-icon-rose", iconColor: "text-destructive" },
  ];

  const quickLinks = [
    { label: "Contacts", description: "Manage all contacts", icon: Users, to: "/admin/clients" },
    { label: "Events", description: "View & build itineraries", icon: CalendarCheck, to: "/admin/events" },
    { label: "Vendors", description: "Vendor directory", icon: Building2, to: "/admin/vendors" },
    { label: "Payments", description: "Track payments", icon: CreditCard, to: "/admin/payments" },
  ];

  const renderCard = (key: string, colSpan: number, widget?: any) => {
    if (key.startsWith("custom_") && widget) {
      return <CustomWidgetCard widget={widget} />;
    }

    switch (key) {
      case "stat_cards":
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {statCards.map((s) => (
              <Link key={s.label} to={s.to} className="rounded-xl border bg-card p-5 hover:shadow-md transition-shadow group h-full">
                <div className="flex items-center justify-between mb-3">
                  <div className={`w-10 h-10 rounded-xl ${s.iconBg} flex items-center justify-center`}>
                    <s.icon className={`w-5 h-5 ${s.iconColor}`} />
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
                <p className="text-2xl font-semibold text-foreground">{s.value}</p>
                <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{s.label}</p>
              </Link>
            ))}
          </div>
        );
      case "usage_limits":
        return <UsageLimits emailsSentToday={emailsSentToday} />;
      case "monthly_earnings":
        return (
          <div className="rounded-xl border bg-card p-5 h-full">
            <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-4 flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-icon-champagne"><DollarSign className="w-4 h-4 text-icon-taupe" /></span> Monthly Earnings
            </h3>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.monthlyEarnings}>
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} />
                  <Tooltip formatter={(value: number) => [`$${value.toLocaleString()}`, "Revenue"]} />
                  <Bar dataKey="amount" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      case "tasks":
        return <TodosWidget />;
      case "contact_pipeline": {
        const typeData = clientTypes.map(ct => ({
          name: ct.label,
          value: stats.clientTypeCounts[ct.key] || 0,
          color: ct.color,
        })).filter(d => d.value > 0);
        const knownTotal = typeData.reduce((sum, d) => sum + d.value, 0);
        const otherCount = stats.totalClients - knownTotal;
        if (otherCount > 0) {
          typeData.push({ name: "Other", value: otherCount, color: "#9ca3af" });
        }
        const totalContacts = stats.totalClients;
        return (
          <div className="rounded-xl border bg-card p-5 h-full">
            <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-icon-lavender"><Users className="w-4 h-4 text-primary" /></span> Contact Types
            </h3>
            <div className="space-y-2 mb-3">
              {typeData.map((seg) => (
                <div key={seg.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                    <span className="text-sm text-foreground">{seg.name}</span>
                  </div>
                  <span className="text-sm font-semibold text-foreground">{seg.value}</span>
                </div>
              ))}
            </div>
            <div className="w-full flex justify-center">
              <div className="w-40 h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={totalContacts > 0 ? typeData : [{ name: "Empty", value: 1, color: "hsl(var(--muted))" }]}
                      cx="50%"
                      cy="50%"
                      innerRadius={38}
                      outerRadius={65}
                      paddingAngle={totalContacts > 0 ? 3 : 0}
                      dataKey="value"
                      stroke="none"
                    >
                      {(totalContacts > 0 ? typeData : [{ name: "Empty", value: 1, color: "hsl(var(--muted))" }]).map((entry, index) => (
                        <Cell key={index} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        );
      }
      case "upcoming_events":
        return (
          <div className="rounded-xl border bg-card p-5 h-full">
            <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-3 flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-icon-sky"><Calendar className="w-4 h-4 text-primary" /></span> Upcoming Events
            </h3>
            {stats.upcomingEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No upcoming events.</p>
            ) : (
              <div className="space-y-2">
                {stats.upcomingEvents.map((t) => (
                  <Link key={t.id} to={`/admin/events/${t.id}`} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors group">
                    <div>
                      <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.destination || "TBD"} • {t.start_date ? new Date(t.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "No date"}
                      </p>
                    </div>
                    <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                      {t.status.replace("_", " ")}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        );
      case "recent_contacts":
        return (
          <div className="rounded-xl border bg-card p-5 h-full">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10"><Clock className="w-4 h-4 text-primary" /></span> Recent Contacts
              </h3>
              <Link to="/admin/clients" className="text-xs text-primary hover:underline">View All →</Link>
            </div>
            <div className="space-y-2">
              {stats.recentClients.map((c) => (
                <Link key={c.id} to={`/admin/clients/${c.id}`} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 transition-colors group">
                  <div>
                    <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                      {c.first_name} {c.last_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(c.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                    {c.client_type}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        );
      case "email_activity":
        return <EmailActivityWidget />;
      case "conversations":
        return <ConversationsWidget />;
      case "quick_links":
        return (
          <div>
            <h3 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground mb-3">Quick Links</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {quickLinks.map((link) => (
                <Link key={link.to} to={link.to} className="rounded-xl border bg-card p-4 hover:border-primary hover:shadow-sm transition-all group">
                  <link.icon className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors mb-2" />
                  <p className="text-sm font-medium text-foreground">{link.label}</p>
                  <p className="text-xs text-muted-foreground">{link.description}</p>
                </Link>
              ))}
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const colSpanClass = (span: number, mobileSpan?: number) => {
    const mobile = mobileSpan === 1 ? "col-span-1" : "col-span-2";
    switch (span) {
      case 1: return `${mobile} lg:col-span-1`;
      case 2: return `${mobile} lg:col-span-2`;
      case 3: return `${mobile} lg:col-span-3`;
      case 4: return `${mobile} lg:col-span-4`;
      default: return `${mobile} lg:col-span-4`;
    }
  };

  // In edit mode, show all cards (including hidden ones); otherwise only visible
  const displayCards = isEditing ? layout : layout.filter(c => c.visible);
  const sortableIds = displayCards.map(c => c.key);

  return (
    <div>
      <AdminPageHeader title={`Welcome Back${firstName ? `, ${firstName}` : ""}!`}>
        <div className="flex items-center gap-1.5 sm:gap-2">
          {isEditing && (
            <>
              <Button variant="outline" size="sm" onClick={resetLayout} className="gap-1.5 shrink-0">
                <RotateCcw className="w-4 h-4" /> <span className="hidden sm:inline">Reset</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShowAddWidget(true)} className="gap-1.5 shrink-0">
                <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Add Widget</span>
              </Button>
            </>
          )}
          <Button
            variant={isEditing ? "default" : "outline"}
            size="sm"
            onClick={() => setIsEditing(!isEditing)}
            className="gap-1.5 shrink-0"
          >
            {isEditing ? (
              <><Check className="w-4 h-4" /> <span className="hidden sm:inline">Done</span></>
            ) : (
              <><Pencil className="w-4 h-4" /> <span className="hidden sm:inline">Edit</span></>
            )}
          </Button>
        </div>
      </AdminPageHeader>

      {isEditing && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-primary/5 border border-primary/20 text-sm text-muted-foreground">
          <strong className="text-foreground">Edit Mode:</strong> Drag widgets to reorder, use the toolbar to resize or hide. Click <strong>Done</strong> when finished.
        </div>
      )}

      <SystemMemoBanner />
      <PendingAgreementsBanner />
      <OnboardingChecklist />
      <AiRecapWidget />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={sortableIds} strategy={rectSortingStrategy}>
          <div className={`grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch ${isEditing ? "pt-4" : ""}`}>
            {displayCards.map((card) => {
              const content = renderCard(card.key, card.colSpan, card.widget);
              if (!content) return null;
              return (
                <div key={card.key} className={`${colSpanClass(card.colSpan, card.mobileColSpan)} ${card.key !== "stat_cards" && card.key !== "quick_links" ? "[&>*]:h-full [&>div]:flex [&>div]:flex-col" : ""}`}>
                  <DashboardEditableWidget
                    card={card}
                    isEditing={isEditing}
                    onSetColSpan={setColSpan}
                    onSetMobileColSpan={setMobileColSpan}
                    onToggleVisibility={toggleVisibility}
                    onRemoveCard={removeCard}
                    onEditCard={(c) => { setEditingWidgetCard(c); setShowAddWidget(true); }}
                  >
                    {content}
                  </DashboardEditableWidget>
                </div>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

      <DashboardAddWidgetSheet
        open={showAddWidget}
        onOpenChange={(open) => { setShowAddWidget(open); if (!open) setEditingWidgetCard(null); }}
        onAddCustomWidget={addCustomWidget}
        editingCard={editingWidgetCard}
        onUpdateCustomWidget={updateCustomWidget}
      />
    </div>
  );
};

export default AdminDashboard;
