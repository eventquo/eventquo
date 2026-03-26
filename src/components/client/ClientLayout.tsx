import FullPageLoader from "@/components/FullPageLoader";
import { Link, Outlet, useLocation, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { CalendarCheck, Receipt, LogOut, UserCog, FileText, ChevronDown, Bell, PenLine, CreditCard, MessageCircle, ClipboardList, ListChecks, X, RefreshCw, ArrowLeft, Users, ThumbsUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import logoFallback from "@/assets/logo-eventquo-white.png";
import { ClientPortalProvider, useClientPortal } from "@/hooks/useClientPortal";


const navItems = [
  { to: "/portal", icon: CalendarCheck, label: "My Events", end: true },
  { to: "/portal/todos", icon: ListChecks, label: "My To-Dos" },
  { to: "/portal/forms", icon: ClipboardList, label: "My Forms" },
  { to: "/portal/invoices", icon: Receipt, label: "My Invoices" },
  { to: "/portal/agreements", icon: FileText, label: "My Agreements" },
  { to: "/portal/guests", icon: Users, label: "Guest List" },
  { to: "/portal/approvals", icon: ThumbsUp, label: "Approvals" },
  { to: "/portal/messages", icon: MessageCircle, label: "Messages" },
];

const ClientLayoutInner = () => {
  const navigate = useNavigate();
  const { user, role, loading, signOut } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { clientId: effectiveClientId, clientIds, isPreview } = useClientPortal();
  const previewClientId = searchParams.get("clientId");
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgBrandColor, setOrgBrandColor] = useState<string | null>(null);
  interface NotificationItem {
    id: string;
    label: string;
    type: "agreement" | "payment" | "message" | "form" | "update";
    link: string;
  }
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => {
    try {
      const stored = localStorage.getItem("eq_dismissed_notifs");
      return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch { return new Set(); }
  });

  const dismissNotification = (id: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      localStorage.setItem("eq_dismissed_notifs", JSON.stringify([...next]));
      return next;
    });
  };

  const clearAllNotifications = () => {
    const allIds = notifications.map((n) => n.id);
    setDismissedIds(() => {
      const next = new Set(allIds);
      localStorage.setItem("eq_dismissed_notifs", JSON.stringify([...next]));
      return next;
    });
  };

  // Listen for storage changes from other components (e.g. auto-dismiss on event view)
  useEffect(() => {
    const onStorage = () => {
      try {
        const stored = localStorage.getItem("eq_dismissed_notifs");
        if (stored) setDismissedIds(new Set(JSON.parse(stored)));
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const visibleNotifications = notifications.filter((n) => !dismissedIds.has(n.id));

  useEffect(() => {
    if (!user) return;
    // In preview mode, wait for the client ID to resolve before fetching anything
    if (isPreview && !effectiveClientId) return;

    if (isPreview && effectiveClientId) {
      // In preview mode, fetch the client's info instead of the admin's
      const fetchClientProfile = async () => {
        const { data: clientRec } = await supabase
          .from("clients")
          .select("first_name, last_name, email, org_id")
          .eq("id", effectiveClientId)
          .maybeSingle();
        if (clientRec) {
          setProfileName([clientRec.first_name, clientRec.last_name].filter(Boolean).join(" ") || null);
          setProfileEmail(clientRec.email || null);
          if (clientRec.org_id) {
            const { data: org } = await supabase
              .from("organizations")
              .select("logo_url, brand_color")
              .eq("id", clientRec.org_id)
              .maybeSingle();
            if (org?.logo_url) setOrgLogoUrl(org.logo_url);
            if ((org as any)?.brand_color) setOrgBrandColor((org as any).brand_color);
          }
        }
      };
      fetchClientProfile();
    } else {
      // Real client
      supabase
        .from("profiles")
        .select("full_name, first_name, last_name, email")
        .eq("id", user.id)
        .single()
        .then(({ data }) => {
          if (data) {
            setProfileName(
              data.full_name ||
                [data.first_name, data.last_name].filter(Boolean).join(" ") ||
                null
            );
            setProfileEmail(data.email || user.email || null);
          } else {
            setProfileEmail(user.email || null);
          }
        });
      // Fetch org logo via client -> org
      const fetchOrgLogo = async () => {
        const { data: clientRec } = await supabase
          .from("clients")
          .select("org_id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (clientRec?.org_id) {
          const { data: org } = await supabase
            .from("organizations")
            .select("logo_url, brand_color")
            .eq("id", clientRec.org_id)
            .maybeSingle();
          if (org?.logo_url) setOrgLogoUrl(org.logo_url);
          if ((org as any)?.brand_color) setOrgBrandColor((org as any).brand_color);
        }
      };
      fetchOrgLogo();
    }
  }, [user, isPreview, effectiveClientId]);

  useEffect(() => {
    if (!user || clientIds.length === 0) return;
    const fetchNotifications = async () => {
      // First get trip IDs for this client to scope agreements, forms, updates
      const { data: clientTrips } = await supabase
        .from("trips")
        .select("id")
        .in("client_id", clientIds);
      const tripIds = (clientTrips || []).map(t => t.id);

      const [agreementsRes, paymentsRes, unreadMsgsRes, tripFormsRes, tripUpdatesRes] = await Promise.all([
        tripIds.length > 0
          ? supabase
              .from("agreements")
              .select("id, title")
              .in("trip_id", tripIds)
              .eq("status", "sent")
          : Promise.resolve({ data: [] }),
        supabase
          .from("payments")
          .select("id, amount, currency")
          .in("client_id", clientIds)
          .eq("status", "pending"),
        supabase
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .in("client_id", clientIds)
          .eq("sender_role", "admin")
          .eq("read", false),
        tripIds.length > 0
          ? (supabase.from("trip_forms" as any) as any)
              .select("form_id, trip_id, forms:form_id(id, name)")
              .in("trip_id", tripIds)
          : Promise.resolve({ data: [] }),
        tripIds.length > 0
          ? supabase
              .from("trip_updates")
              .select("id, title, trip_id, trips:trip_id(name)")
              .in("trip_id", tripIds)
              .order("created_at", { ascending: false })
              .limit(20)
          : Promise.resolve({ data: [] }),
      ]);

      const items: NotificationItem[] = [];

      // Agreements needing signature
      (agreementsRes.data ?? []).forEach((a) => {
        items.push({
          id: `agreement-${a.id}`,
          label: `"${a.title}" needs your signature`,
          type: "agreement",
          link: "/portal/agreements",
        });
      });

      // Invoices needing payment
      (paymentsRes.data ?? []).forEach((p) => {
        const amt = new Intl.NumberFormat("en", { style: "currency", currency: p.currency || "cad" }).format(p.amount);
        items.push({
          id: `payment-${p.id}`,
          label: `Invoice for ${amt} needs payment`,
          type: "payment",
          link: "/portal/invoices",
        });
      });

      // Unread messages
      const unreadCount = unreadMsgsRes.count ?? 0;
      if (unreadCount > 0) {
        items.push({
          id: "unread-messages",
          label: `${unreadCount} new message${unreadCount > 1 ? "s" : ""}`,
          type: "message",
          link: "/portal/messages",
        });
      }

      // Pending forms
      const linkedForms = (tripFormsRes.data as any[]) || [];
      if (linkedForms.length > 0 && clientIds.length > 0) {
        const formIds = linkedForms.map((tf: any) => tf.form_id);
        const { data: subs } = await supabase
          .from("form_submissions")
          .select("form_id")
          .in("client_id", clientIds)
          .in("form_id", formIds);
        const submittedIds = new Set((subs || []).map((s) => s.form_id));
        const pendingForms = linkedForms.filter(
          (tf: any) => !submittedIds.has(tf.form_id) && tf.forms
        );
        pendingForms.forEach((tf: any) => {
          items.push({
            id: `form-${tf.form_id}`,
            label: `"${tf.forms.name}" form has been added`,
            type: "form",
            link: "/portal/forms",
          });
        });
      }

      // Event updates
      (tripUpdatesRes.data ?? []).forEach((u: any) => {
        const tripName = u.trips?.name || "An event";
        items.push({
          id: `update-${u.id}`,
          label: `${tripName} has been updated`,
          type: "update",
          link: "/portal",
        });
      });

      setNotifications(items);
    };
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [user, clientIds]);

  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (role === "admin" && !isPreview) return <Navigate to="/admin" replace />;
  if (role === "super_admin" && !isPreview) return <Navigate to="/super-admin" replace />;
  if (role === "vendor") return <Navigate to="/vendor-portal" replace />;

  const initials = (profileName || profileEmail || "?").charAt(0).toUpperCase();

  // Compute per-tab badge counts from visible (not dismissed) notifications only
  const tabBadges: Record<string, number> = {};
  visibleNotifications.forEach((n) => {
    const route = n.link;
    tabBadges[route] = (tabBadges[route] || 0) + 1;
  });

  // Build preview query string to propagate through nav links
  const previewQuery = isPreview ? `?preview=true${previewClientId ? `&clientId=${previewClientId}` : ""}` : "";

  return (
    <div className="min-h-screen bg-muted">
      {/* Preview Banner */}
      {isPreview && (
        <div className="bg-accent text-accent-foreground px-4 py-2 text-center text-sm font-sans font-medium flex items-center justify-center gap-3">
          <span>Client Portal Preview Mode{profileName ? ` — ${profileName}` : ""}</span>
          <Link
            to="/admin"
            className="inline-flex items-center gap-1 underline hover:no-underline text-xs"
          >
            <ArrowLeft className="w-3 h-3" /> Back to Admin
          </Link>
        </div>
      )}
      {/* Hero Header */}
      <header className="relative bg-primary" style={orgBrandColor ? { backgroundColor: orgBrandColor } : undefined}>

        <div className="relative z-10 container mx-auto px-4 sm:px-6">
          {/* Top row: logo + user badge */}
          <div className="flex items-center justify-between pt-6 pb-4">
            <img src={orgLogoUrl || logoFallback} alt="Logo" className="h-8 sm:h-10" />

            <div className="flex items-center gap-2">
              {/* Glass user badge */}
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/20 transition-colors">
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="bg-accent/30 text-accent text-xs font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="hidden sm:block text-left">
                    {profileName && (
                      <p className="text-xs font-medium text-white/90 leading-tight truncate max-w-[120px]">
                        {profileName}
                      </p>
                    )}
                    <p className="text-[10px] text-white/50 leading-tight truncate max-w-[120px]">
                      {profileEmail}
                    </p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-white/50" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {!isPreview && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link to="/portal/profile">
                        <UserCog className="w-4 h-4 mr-2" /> Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={signOut}>
                      <LogOut className="w-4 h-4 mr-2" /> Sign Out
                    </DropdownMenuItem>
                  </>
                )}
                {isPreview && (
                  <DropdownMenuItem asChild>
                    <Link to="/admin">
                      <ArrowLeft className="w-4 h-4 mr-2" /> Back to Admin
                    </Link>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
              </DropdownMenu>

              {/* Notification bell */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="relative flex items-center justify-center px-3 py-2 rounded-lg bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/20 transition-colors self-stretch">
                    <Bell className="w-5 h-5 text-white/80" />
                    {visibleNotifications.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-accent text-accent-foreground text-[10px] font-bold px-1">
                        {visibleNotifications.length}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72">
                  {visibleNotifications.length === 0 ? (
                    <div className="px-3 py-4 text-center text-sm text-muted-foreground">
                      You're all caught up!
                    </div>
                  ) : (
                    <>
                      {visibleNotifications.map((n) => (
                        <div key={n.id} className="flex items-center gap-1 group">
                          <DropdownMenuItem
                            onClick={() => navigate(n.link + previewQuery)}
                            className="cursor-pointer flex-1 min-w-0"
                          >
                            {n.type === "agreement" ? (
                              <PenLine className="w-4 h-4 mr-2 shrink-0 text-accent" />
                            ) : n.type === "message" ? (
                              <MessageCircle className="w-4 h-4 mr-2 shrink-0 text-accent" />
                            ) : n.type === "form" ? (
                              <ClipboardList className="w-4 h-4 mr-2 shrink-0 text-accent" />
                            ) : n.type === "update" ? (
                              <RefreshCw className="w-4 h-4 mr-2 shrink-0 text-accent" />
                            ) : (
                              <CreditCard className="w-4 h-4 mr-2 shrink-0 text-accent" />
                            )}
                            <span className="truncate">{n.label}</span>
                          </DropdownMenuItem>
                          <button
                            onClick={(e) => { e.stopPropagation(); dismissNotification(n.id); }}
                            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mr-1"
                            title="Dismiss"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <div className="border-t border-border mt-1 pt-1 px-2 pb-1">
                        <button
                          onClick={clearAllNotifications}
                          className="w-full text-xs text-muted-foreground hover:text-foreground py-1.5 text-center transition-colors"
                        >
                          Clear all
                        </button>
                      </div>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Navigation tabs */}
          <nav className="flex gap-1 pb-0 -mb-px">
            {navItems.map((item) => {
              const active = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              const badgeCount = tabBadges[item.to] || 0;
              return (
                <Link
                  key={item.to}
                  to={item.to + previewQuery}
                  className={`relative flex items-center gap-2 px-4 py-2.5 text-sm font-sans font-medium rounded-t-md transition-colors ${
                    active
                      ? "bg-muted text-foreground"
                      : "text-white/70 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{item.label}</span>
                  {badgeCount > 0 && (
                    <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-accent text-accent-foreground text-[10px] font-bold px-1">
                      {badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="container mx-auto px-4 sm:px-6 py-6 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
};

const ClientLayout = () => (
  <ClientPortalProvider>
    <ClientLayoutInner />
  </ClientPortalProvider>
);

export default ClientLayout;
