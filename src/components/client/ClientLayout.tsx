import FullPageLoader from "@/components/FullPageLoader";
import { Link, Outlet, useLocation, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { CalendarCheck, Receipt, LogOut, UserCog, FileText, ChevronDown, Bell, PenLine, CreditCard, MessageCircle, ClipboardList, ListChecks, X, RefreshCw, ArrowLeft, Users, ThumbsUp, Heart, Images, FolderOpen, LifeBuoy } from "lucide-react";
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
import ChatWindow from "@/components/chat/ChatWindow";
import ClientPortalSidebar from "@/components/client/ClientPortalSidebar";


const navItems = [
  { to: "/portal", icon: CalendarCheck, label: "My Events", end: true },
  { to: "/portal/todos", icon: ListChecks, label: "My To-Dos" },
  { to: "/portal/forms", icon: ClipboardList, label: "My Forms" },
  { to: "/portal/invoices", icon: Receipt, label: "My Invoices" },
  { to: "/portal/agreements", icon: FileText, label: "My Agreements" },
  { to: "/portal/guests", icon: Users, label: "Guest List" },
  { to: "/portal/approvals", icon: ThumbsUp, label: "Approvals" },
  { to: "/portal/gallery", icon: Images, label: "Gallery" },
  { to: "/portal/files", icon: FolderOpen, label: "My Files" },
  { to: "/portal/support", icon: LifeBuoy, label: "Support" },
];

const ClientLayoutInner = () => {
  const navigate = useNavigate();
  const { user, role, loading, signOut } = useAuth();
  const location = useLocation();
  const isEventDetailPage = /^\/portal\/events\/[^/]+$/.test(location.pathname);
  const [searchParams] = useSearchParams();
  const { clientId: effectiveClientId, clientIds, isPreview } = useClientPortal();
  const previewClientId = searchParams.get("clientId");
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgBrandColor, setOrgBrandColor] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChat, setUnreadChat] = useState(0);
  const [weddingSiteTripId, setWeddingSiteTripId] = useState<string | null>(null);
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

  // Check if client has a wedding website (event-specific)
  useEffect(() => {
    if (clientIds.length === 0) return;
    (async () => {
      const { data: clientTrips } = await supabase
        .from("trips")
        .select("id")
        .in("client_id", clientIds);
      const tripIds = (clientTrips || []).map(t => t.id);
      if (tripIds.length === 0) return;
      const { data } = await supabase
        .from("wedding_websites")
        .select("id, trip_id")
        .in("trip_id", tripIds)
        .limit(1)
        .maybeSingle();
      setWeddingSiteTripId(data?.trip_id ?? null);
    })();
  }, [clientIds]);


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
          link: "__open_chat__",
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

  // Track unread chat count separately for the floating button
  useEffect(() => {
    if (clientIds.length === 0) return;
    const fetchUnread = async () => {
      const { count } = await supabase
        .from("chat_messages")
        .select("id", { count: "exact", head: true })
        .in("client_id", clientIds)
        .eq("sender_role", "admin")
        .eq("read", false);
      setUnreadChat(count ?? 0);
    };
    fetchUnread();
    // Subscribe to realtime for instant updates
    const channels = clientIds.map((cid) =>
      supabase
        .channel(`chat-unread-${cid}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: `client_id=eq.${cid}` }, () => fetchUnread())
        .subscribe()
    );
    return () => { channels.forEach((ch) => supabase.removeChannel(ch)); };
  }, [clientIds]);

  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (role === "admin" && !isPreview) return <Navigate to="/admin" replace />;
  if (role === "super_admin" && !isPreview) return <Navigate to="/super-admin" replace />;
  if (role === "vendor") return <Navigate to="/company-portal" replace />;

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
    <div className="min-h-screen bg-background">
      {/* Preview Banner */}
      {isPreview && (
        <div className="bg-primary text-primary-foreground px-4 py-2 text-center text-xs font-sans font-medium flex items-center justify-center gap-3">
          <span>Preview Mode{profileName ? ` — ${profileName}` : ""}</span>
          <Link
            to="/admin"
            className="inline-flex items-center gap-1 underline hover:no-underline text-[10px]"
          >
            <ArrowLeft className="w-3 h-3" /> Back
          </Link>
        </div>
      )}

      {/* Modern Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="container mx-auto px-4 sm:px-6">
          {/* Top row */}
          <div className="flex items-center justify-between h-16">
            <img src={orgLogoUrl || logoFallback} alt="Logo" className="h-7 sm:h-8 dark:brightness-200" style={!orgLogoUrl ? { filter: "brightness(0)" } : undefined} />

            <div className="flex items-center gap-1.5">
              {/* Notification bell */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="relative flex items-center justify-center w-9 h-9 rounded-full hover:bg-muted transition-colors">
                    <Bell className="w-[18px] h-[18px] text-muted-foreground" />
                    {visibleNotifications.length > 0 && (
                      <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1">
                        {visibleNotifications.length}
                      </span>
                    )}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80 rounded-xl p-1">
                  <p className="px-3 py-2 text-xs font-semibold text-muted-foreground tracking-wide uppercase">Notifications</p>
                  {visibleNotifications.length === 0 ? (
                    <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                      You're all caught up! ✨
                    </div>
                  ) : (
                    <>
                      {visibleNotifications.map((n) => (
                        <div key={n.id} className="flex items-center gap-1 group">
                          <DropdownMenuItem
                            onClick={() => {
                              if (n.link === "__open_chat__") {
                                setChatOpen(true);
                              } else {
                                navigate(n.link + previewQuery);
                              }
                            }}
                            className="cursor-pointer flex-1 min-w-0 rounded-lg"
                          >
                            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0 mr-2.5">
                              {n.type === "agreement" ? (
                                <PenLine className="w-3.5 h-3.5 text-foreground" />
                              ) : n.type === "message" ? (
                                <MessageCircle className="w-3.5 h-3.5 text-foreground" />
                              ) : n.type === "form" ? (
                                <ClipboardList className="w-3.5 h-3.5 text-foreground" />
                              ) : n.type === "update" ? (
                                <RefreshCw className="w-3.5 h-3.5 text-foreground" />
                              ) : (
                                <CreditCard className="w-3.5 h-3.5 text-foreground" />
                              )}
                            </div>
                            <span className="truncate text-sm">{n.label}</span>
                          </DropdownMenuItem>
                          <button
                            onClick={(e) => { e.stopPropagation(); dismissNotification(n.id); }}
                            className="p-1 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mr-1"
                            title="Dismiss"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <div className="border-t border-border mt-1 pt-1 px-2 pb-1">
                        <button
                          onClick={clearAllNotifications}
                          className="w-full text-xs text-muted-foreground hover:text-foreground py-1.5 text-center transition-colors rounded-md"
                        >
                          Clear all
                        </button>
                      </div>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* User menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full hover:bg-muted transition-colors">
                    <Avatar className="h-8 w-8 border-2 border-muted">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <ChevronDown className="w-3 h-3 text-muted-foreground hidden sm:block" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl p-1">
                  <div className="px-3 py-2.5 border-b border-border mb-1">
                    {profileName && <p className="text-sm font-medium text-foreground truncate">{profileName}</p>}
                    <p className="text-xs text-muted-foreground truncate">{profileEmail}</p>
                  </div>
                  {!isPreview && (
                    <>
                      <DropdownMenuItem asChild className="rounded-lg">
                        <Link to="/portal/profile">
                          <UserCog className="w-4 h-4 mr-2" /> Profile
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={signOut} className="rounded-lg text-destructive focus:text-destructive">
                        <LogOut className="w-4 h-4 mr-2" /> Sign Out
                      </DropdownMenuItem>
                    </>
                  )}
                  {isPreview && (
                    <DropdownMenuItem asChild className="rounded-lg">
                      <Link to="/admin">
                        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Admin
                      </Link>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Navigation — horizontal scroll on mobile, pill-style tabs */}
          <nav className="flex gap-1 overflow-x-auto scrollbar-hide -mb-px pb-0" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
            {[...navItems, ...(weddingSiteTripId ? [{ to: `/portal/events/${weddingSiteTripId}/wedding-website`, icon: Heart, label: "Our Website" }] : [])].map((item) => {
              const active = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              const badgeCount = tabBadges[item.to] || 0;
              return (
                <Link
                  key={item.to}
                  to={item.to + previewQuery}
                  className={`relative flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-sans font-medium whitespace-nowrap rounded-full mb-2 transition-all ${
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {badgeCount > 0 && (
                    <span className={`min-w-[16px] h-4 flex items-center justify-center rounded-full text-[10px] font-bold px-1 ${
                      active
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-destructive text-destructive-foreground"
                    }`}>
                      {badgeCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main content + Sidebar + Chat */}
      <div className="flex flex-1 min-h-0">
        <main className={`flex-1 transition-all duration-300 ${chatOpen ? "mr-0" : ""}`}>
          <div className={isEventDetailPage ? "" : "container mx-auto px-4 sm:px-6 py-6 lg:py-10"}>
            <div className={isEventDetailPage ? "" : "flex gap-8"}>
              <div className="flex-1 min-w-0">
                <Outlet />
              </div>
              {!isEventDetailPage && (
                <aside className="hidden lg:block w-[300px] shrink-0">
                  <div className="sticky top-28">
                    <ClientPortalSidebar />
                  </div>
                </aside>
              )}
            </div>
          </div>
        </main>

        {/* Chat sidebar */}
        <aside
          className={`fixed right-0 top-0 h-full z-40 bg-card border-l border-border shadow-xl flex flex-col transition-transform duration-300 ease-in-out ${
            chatOpen ? "translate-x-0" : "translate-x-full"
          }`}
          style={{ width: "min(380px, 100vw)" }}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-semibold text-foreground">Chat with your Planner</h3>
            </div>
            <button
              onClick={() => setChatOpen(false)}
              className="p-1.5 rounded-lg hover:bg-muted transition-colors"
            >
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="flex-1 min-h-0">
            {chatOpen && effectiveClientId && (
              <ChatWindow clientId={effectiveClientId} isGuest={false} clientName={profileName || undefined} />
            )}
          </div>
        </aside>
      </div>

      {/* Floating chat button */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:shadow-xl hover:scale-105 transition-all flex items-center justify-center"
          title="Chat with your planner"
        >
          <MessageCircle className="w-6 h-6" />
          {unreadChat > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[11px] font-bold px-1">
              {unreadChat}
            </span>
          )}
        </button>
      )}

      {/* Backdrop on mobile */}
      {chatOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={() => setChatOpen(false)}
        />
      )}
    </div>
  );
};

const ClientLayout = () => (
  <ClientPortalProvider>
    <ClientLayoutInner />
  </ClientPortalProvider>
);

export default ClientLayout;
