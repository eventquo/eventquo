import FullPageLoader from "@/components/FullPageLoader";
import TopLoadingBar from "@/components/ui/TopLoadingBar";
import { registerPWAIfAdmin } from "@/lib/registerPWA";
import IncomingCallOverlay from "@/components/admin/IncomingCallOverlay";
import { TwilioDeviceProvider } from "@/hooks/useTwilioDevice";
import { Link, Outlet, useLocation, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import logoWhite from "@/assets/logo-eventquo-white.png";
import logoMark from "@/assets/logo-mark-white.png";
import {
  Users, CalendarCheck, Building2, CreditCard, LogOut, Menu, LayoutDashboard, MessageCircle, UserPlus, Settings, FileText, ClipboardList, TextCursorInput, ChevronUp, Bug, Shield, CheckSquare, Workflow, PanelLeftClose, PanelLeft, Lock, GraduationCap, X, Bell, BellOff, Package, Clock, ScrollText, LifeBuoy, Megaphone, BadgeCheck, CircleDot, CircleSlash,
} from "lucide-react";
import { usePartnerMembership } from "@/hooks/usePartnerMembership";
import { useLearnProgress } from "@/hooks/useLearnProgress";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Suspense, useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import TrialBanner from "@/components/admin/TrialBanner";
import WhiteGloveBanner from "@/components/admin/WhiteGloveBanner";
import PendingCheckoutBanner from "@/components/admin/PendingCheckoutBanner";
import BugReportButton from "@/components/admin/BugReportButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import { useUnreadCounts } from "@/hooks/useUnreadCounts";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import { useOrgModules, ModuleKey } from "@/hooks/useOrgModules";
import { useOrgPersona } from "@/hooks/useOrgPersona";
import { useChatPresence } from "@/hooks/useChatPresence";
import SupportOnlinePill from "@/components/admin/SupportOnlinePill";
import { usePendingSupportChats } from "@/hooks/usePendingSupportChats";
import SuperAdminSupportAlert from "@/components/super-admin/SuperAdminSupportAlert";
import { useDesktopChatNotifications } from "@/hooks/useDesktopChatNotifications";

import { prefetchAdminRoutes } from "@/lib/prefetchAdminRoutes";

const allNavItems = [
  { to: "/admin", icon: LayoutDashboard, label: "Dashboard", end: true, sidebarKey: "dashboard" },
  { to: "/admin/todos", icon: CheckSquare, label: "To Do", moduleKey: "todos" as ModuleKey, sidebarKey: "todos" },
  { to: "/admin/conversations", icon: MessageCircle, label: "Conversations", notifyKey: "messages" as const, minTier: "package_two", sidebarKey: "conversations" },
  { to: "/admin/clients", icon: Users, label: "Contacts", notifyKey: "clients" as const, sidebarKey: "clients" },
  { to: "/admin/companies", icon: Building2, label: "Companies", moduleKey: "vendors" as ModuleKey, sidebarKey: "vendors" },
  { to: "/admin/events", icon: CalendarCheck, label: "Events", moduleKey: "events" as ModuleKey, sidebarKey: "events" },
  { to: "/admin/appointments", icon: Clock, label: "Appointments", notifyKey: "appointments" as const, moduleKey: "appointments" as ModuleKey, sidebarKey: "appointments" },
  { to: "/admin/flows", icon: Workflow, label: "Task Flows", minTier: "package_two", hideOnMobile: true, moduleKey: "task_flows" as ModuleKey, sidebarKey: "task_flows" },
  { to: "/admin/staff", icon: UserPlus, label: "Staff", minTier: "package_three", moduleKey: "staff" as ModuleKey, sidebarKey: "staff" },
  { to: "/admin/rentals", icon: Package, label: "Rentals", moduleKey: "rentals" as ModuleKey, sidebarKey: "rentals" },
  { to: "/admin/forms", icon: TextCursorInput, label: "Forms", minTier: "package_two", hideOnMobile: true, sidebarKey: "forms" },
  { to: "/admin/agreements", icon: ScrollText, label: "Agreements", notifyKey: "agreements" as const, alwaysVisible: true },
  { to: "/admin/newsletters", icon: Megaphone, label: "Newsletters", minTier: "package_two", moduleKey: "newsletters" as ModuleKey, sidebarKey: "newsletters", hideOnMobile: true },
  { to: "/admin/payments", icon: CreditCard, label: "Accounting", minTier: "package_two", sidebarKey: "payments" },
  
];

const COLLAPSED_KEY = "eq-sidebar-collapsed";

const TIER_LEVEL: Record<string, number> = {
  package_one: 1,
  package_two: 2,
  package_three: 3,
};

const AdminLayout = () => {
  const { role, loading, signOut, user, subscription, refreshSubscription } = useAuth();
  const { membership: partnerMembership } = usePartnerMembership();
  const location = useLocation();
  const navigate = useNavigate();
  const learn = useLearnProgress();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(COLLAPSED_KEY) === "true"; } catch { return false; }
  });
  const [unreadClientsCount, setUnreadClientsCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const { counts: conversationUnread } = useUnreadCounts();
  const conversationUnreadTotal = conversationUnread.total;
  const [pendingAgreementsCount, setPendingAgreementsCount] = useState(0);
  const [upcomingAppointmentsCount, setUpcomingAppointmentsCount] = useState(0);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileInitials, setProfileInitials] = useState("?");
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgMonogramUrl, setOrgMonogramUrl] = useState<string | null>(null);
  const bugReportTrigger = useRef<(() => void) | null>(null);
  
  const { hasConnectedInbox } = useConnectedInbox();
  const pushNotifications = usePushNotifications();
  const { addons } = useOrgAddons();

  // Notify the EventQuo team when a trial user logs in (server throttles to 1 email / 12h per account).
  useEffect(() => {
    if (!user || role !== "admin" || subscription.loading || !subscription.onTrial) return;
    try {
      if (sessionStorage.getItem("trial_login_alerted")) return;
      sessionStorage.setItem("trial_login_alerted", "1");
    } catch { /* ignore */ }
    supabase.functions.invoke("trial-login-alert").catch(() => { /* non-blocking */ });
  }, [user, role, subscription.loading, subscription.onTrial]);
  // Finish a pending AppSumo license activation after signup/sign-in.
  useEffect(() => {
    if (!user || role !== "admin") return;
    let t: string | null = null;
    try { t = localStorage.getItem("appsumo_pending_token"); } catch { /* ignore */ }
    if (!t) return;
    supabase.functions.invoke("appsumo-redeem", { body: { t } }).then(({ data, error }) => {
      if (!error && data?.success) {
        try { localStorage.removeItem("appsumo_pending_token"); } catch { /* ignore */ }
        toast.success("Your AppSumo license is active!");
        refreshSubscription?.();
      }
    }).catch(() => { /* retry next load */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, role]);
  const { modules: orgModules } = useOrgModules();
  const { isSidebarItemEnabled, config: personaConfig, loading: personaLoading } = useOrgPersona();
  const chatPresence = useChatPresence();
  const { pendingChats: pendingSupportChats, count: pendingSupportChatCount } = usePendingSupportChats({ enabled: role === "super_admin" });
  useDesktopChatNotifications();

  // Intercept tel: and sms: links when communication hub is active
  useEffect(() => {
    if (!addons.communication_hub) return;
    const handler = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      if (href.startsWith("tel:")) {
        e.preventDefault();
        const number = href.replace("tel:", "").trim();
        navigate("/admin/conversations", { state: { openDialer: true, dialerNumber: number } });
      } else if (href.startsWith("sms:")) {
        e.preventDefault();
        const number = href.replace(/sms:([^?]*).*/, "$1").trim();
        navigate("/admin/conversations", { state: { openSms: true, smsNumber: number } });
      }
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, [addons.communication_hub, navigate]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(COLLAPSED_KEY, String(next)); } catch {}
      return next;
    });
  };

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name, first_name, last_name, email, avatar_url").eq("id", user.id).single().then(({ data }) => {
      if (data) {
        setProfileAvatarUrl(data.avatar_url || null);
        const fn = data.first_name || "";
        const ln = data.last_name || "";
        setProfileName(data.full_name || [fn, ln].filter(Boolean).join(" ") || null);
        setProfileEmail(data.email || user.email || null);
        // Build two-letter initials from first + last name
        const initials = [fn.charAt(0), ln.charAt(0)].filter(Boolean).join("").toUpperCase();
        setProfileInitials(initials || (data.full_name?.charAt(0) || data.email?.charAt(0) || "?").toUpperCase());
      } else {
        setProfileEmail(user.email || null);
        setProfileInitials((user.email?.charAt(0) || "?").toUpperCase());
      }
    });
    const fetchOrgLogo = async () => {
      const { data: activeOrgId } = await supabase.rpc("get_user_org_id");
      if (activeOrgId) {
        const { data: org } = await supabase
          .from("organizations")
          .select("logo_url, monogram_url, plan")
          .eq("id", activeOrgId)
          .maybeSingle();

        // Check if white_label override is enabled
        const { data: overrideData } = await (supabase.from("org_feature_overrides" as any) as any)
          .select("enabled")
          .eq("org_id", activeOrgId)
          .eq("override_key", "white_label")
          .maybeSingle();

        const isWhiteLabel = overrideData?.enabled === true;
        const isHighTier = ["package_three", "enterprise"].includes(org?.plan || "");

        if (org?.logo_url && (isHighTier || isWhiteLabel)) {
          setOrgLogoUrl(org.logo_url);
        }
        if ((org as any)?.monogram_url && (isHighTier || isWhiteLabel)) {
          setOrgMonogramUrl((org as any).monogram_url);
        }
      }
    };
    fetchOrgLogo();
  }, [user]);

  const [adminOrgId, setAdminOrgId] = useState<string | null>(null);

  useEffect(() => {
    const fetchOrg = async () => {
      const { data } = await supabase.rpc("get_user_org_id");
      if (data) setAdminOrgId(data);
    };
    if (user) fetchOrg();
  }, [user]);

  useEffect(() => {
    if (!adminOrgId) return;
    const checkUnreadClients = async () => {
      const { count } = await supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false)
        .eq("org_id", adminOrgId);
      setUnreadClientsCount(count ?? 0);
    };
    const checkUnreadMessages = async () => {
      const { count } = await supabase
        .from("chat_messages")
        .select("id", { count: "exact", head: true })
        .eq("read", false)
        .eq("sender_role", "client");
      setUnreadMessagesCount(count ?? 0);
    };
    const checkUnreadSupport = async () => {
      const { count } = await supabase
        .from("support_messages")
        .select("id", { count: "exact", head: true })
        .eq("read", false)
        .eq("sender_role", "super_admin")
        .eq("org_id", adminOrgId);
      setUnreadSupportCount(count ?? 0);
    };
    const checkPendingAgreements = async () => {
      const { count } = await (supabase.from("agreements" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("org_id", adminOrgId)
        .eq("status", "signed")
        .eq("is_planner_approved", false);
      setPendingAgreementsCount(count ?? 0);
    };
    const checkUpcomingAppointments = async () => {
      const nowIso = new Date().toISOString();
      const in24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const { count } = await supabase
        .from("appointments")
        .select("id", { count: "exact", head: true })
        .eq("org_id", adminOrgId)
        .neq("status", "cancelled")
        .gte("start_time", nowIso)
        .lte("start_time", in24h);
      setUpcomingAppointmentsCount(count ?? 0);
    };
    checkUnreadClients();
    checkUnreadMessages();
    checkUnreadSupport();
    checkPendingAgreements();
    checkUpcomingAppointments();
    const clientsChannel = supabase
      .channel("clients-unread")
      .on("postgres_changes", { event: "*", schema: "public", table: "clients" }, (payload) => {
        checkUnreadClients();
        if (payload.eventType === "INSERT") {
          const c = payload.new as { first_name?: string; last_name?: string };
          toast(`New contact: ${c.first_name || ""} ${c.last_name || ""}`.trim(), {
            icon: <UserPlus className="w-4 h-4 text-accent" />,
          });
        }
      })
      .subscribe();
    const messagesChannel = supabase
      .channel("messages-unread")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, checkUnreadMessages)
      .subscribe();
    const supportChannel = supabase
      .channel("support-unread")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, checkUnreadSupport)
      .subscribe();
    const agreementsChannel = supabase
      .channel("agreements-pending")
      .on("postgres_changes", { event: "*", schema: "public", table: "agreements" }, checkPendingAgreements)
      .subscribe();
    const appointmentsChannel = supabase
      .channel("appointments-upcoming")
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, checkUpcomingAppointments)
      .subscribe();
    const appointmentsTick = setInterval(checkUpcomingAppointments, 5 * 60 * 1000);
    return () => {
      supabase.removeChannel(clientsChannel);
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(supportChannel);
      supabase.removeChannel(agreementsChannel);
      supabase.removeChannel(appointmentsChannel);
      clearInterval(appointmentsTick);
    };
  }, [adminOrgId]);

  useEffect(() => { registerPWAIfAdmin(); }, []);

  // Warm up admin route chunks during idle time so navigating between
  // pages doesn't trigger a slow on-demand chunk download each click.
  useEffect(() => { prefetchAdminRoutes(); }, []);

  const isMobile = useIsMobile();

  if (loading || personaLoading) return <FullPageLoader />;
  if (role !== "admin" && role !== "super_admin") return <Navigate to="/dashboard" replace />;

  const isImpersonating = typeof window !== "undefined" && !!sessionStorage.getItem("impersonating_as");
  const shouldEnforceTiers = role !== "super_admin" || isImpersonating;
  const currentTierLevel = subscription.onTrial
    ? TIER_LEVEL.package_three
    : subscription.tier ? (TIER_LEVEL[subscription.tier] ?? 0) : 0;

  const navItems = allNavItems.filter(item => {
    if ('hideOnMobile' in item && item.hideOnMobile && isMobile) return false;
    if ('moduleKey' in item && item.moduleKey && !orgModules[item.moduleKey]) return false;
    // Persona-based sidebar filtering
    if (item.sidebarKey && personaConfig.presetName && !isSidebarItemEnabled(item.sidebarKey)) return false;
    return true;
  });

  const NavItem = ({ item }: { item: typeof allNavItems[number] }) => {
    const active = item.end
      ? location.pathname === item.to
      : location.pathname.startsWith(item.to);

    const notifyCount = "notifyKey" in item
      ? item.notifyKey === "clients" ? unreadClientsCount
      : item.notifyKey === "agreements" ? pendingAgreementsCount
      : item.notifyKey === "appointments" ? upcomingAppointmentsCount
      : conversationUnreadTotal
      : 0;

    const isLocked = shouldEnforceTiers && !subscription.loading && item.minTier
      ? currentTierLevel < (TIER_LEVEL[item.minTier] ?? 0)
      : false;

    const content = (
      <Link
        to={item.to}
        onClick={() => setSidebarOpen(false)}
        className={cn(
          "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-sans transition-all relative",
          collapsed ? "justify-center" : "",
          isLocked
            ? "text-primary-foreground/30 hover:text-primary-foreground/40"
            : active
              ? "bg-primary-foreground/15 text-primary-foreground shadow-sm"
              : "text-primary-foreground/60 hover:bg-primary-foreground/10 hover:text-primary-foreground"
        )}
      >
        <item.icon className="w-[18px] h-[18px] shrink-0" />
        {!collapsed && <span className="flex-1">{item.label}</span>}
        {isLocked && !collapsed && (
          <Lock className="w-3.5 h-3.5 text-primary-foreground/25 shrink-0" />
        )}
        {isLocked && collapsed && (
          <Lock className="w-2.5 h-2.5 text-primary-foreground/25 absolute -top-0.5 -right-0.5" />
        )}
        {!isLocked && notifyCount > 0 && (
          <span className={cn(
            "min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-semibold flex items-center justify-center",
            collapsed && "absolute -top-1 -right-1"
          )}>
            {notifyCount > 99 ? "99+" : notifyCount}
          </span>
        )}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>{content}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            <p>{item.label}{isLocked ? " 🔒" : ""}</p>
          </TooltipContent>
        </Tooltip>
      );
    }

    return content;
  };

  return (
    <TwilioDeviceProvider>
    <TooltipProvider>
      <IncomingCallOverlay />
      <div className="h-screen flex bg-muted overflow-hidden">
        {/* Desktop Sidebar */}
        <aside
          className={cn(
            "hidden lg:flex fixed inset-y-0 left-0 z-50 bg-primary text-primary-foreground flex-col transition-all duration-300 ease-in-out lg:static lg:h-screen",
            collapsed ? "lg:w-[72px]" : "lg:w-64",
          )}
        >
          {/* Logo + Persona Indicator */}
          <div className={cn(
            "border-b border-primary-foreground/10 flex items-center shrink-0 transition-all duration-300",
            collapsed ? "p-3 justify-center h-16" : "p-5 justify-center h-16"
          )}>
            <div className="inline-flex items-center">
              {collapsed ? (
                <img src={orgMonogramUrl || logoMark} alt="EventQuo" className="h-7 w-7 object-contain" />
              ) : (
                <img src={orgLogoUrl || logoWhite} alt="EventQuo" className="h-8" />
              )}
            </div>
          </div>

          {/* Nav */}
          <nav className={cn(
            "flex-1 py-3 space-y-1 overflow-y-auto",
            collapsed ? "px-2" : "px-3"
          )}>
            {learn.showInSidebar && !collapsed && (
              <div className="relative mb-2 rounded-xl bg-gradient-to-br from-accent/20 to-primary-foreground/10 border border-primary-foreground/15 p-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    learn.dismiss();
                    toast("Training moved to Settings", {
                      description: "You can always access Learn from Settings → Learning.",
                      icon: <GraduationCap className="w-4 h-4" />,
                    });
                  }}
                  className="absolute top-2 right-2 text-primary-foreground/40 hover:text-primary-foreground/70 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <Link
                  to="/admin/learn"
                  className="block"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <GraduationCap className="w-4 h-4 text-accent shrink-0" />
                    <span className="text-sm font-semibold text-primary-foreground">Get Started</span>
                  </div>
                  <Progress value={learn.progressPct} className="h-1.5 mb-1.5 bg-primary-foreground/10" />
                  <p className="text-[10px] text-primary-foreground/50">{learn.completedCount}/{learn.totalLessons} lessons · {learn.progressPct}%</p>
                </Link>
              </div>
            )}
            {learn.showInSidebar && collapsed && (
              <Tooltip delayDuration={0}>
                <TooltipTrigger asChild>
                  <Link
                    to="/admin/learn"
                    className="flex items-center justify-center px-3 py-2.5 rounded-xl text-primary-foreground/60 hover:bg-primary-foreground/10 hover:text-primary-foreground transition-all relative"
                  >
                    <GraduationCap className="w-[18px] h-[18px]" />
                    {learn.progressPct < 100 && (
                      <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-accent" />
                    )}
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  <p>Learn · {learn.progressPct}%</p>
                </TooltipContent>
              </Tooltip>
            )}

            {navItems.map((item) => (
              <NavItem key={item.to} item={item} />
            ))}

          </nav>


          {/* Collapse toggle — desktop only */}
          <div className="flex px-3 py-2 border-t border-primary-foreground/10">
            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <button
                  onClick={toggleCollapsed}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-sans text-primary-foreground/60 hover:bg-primary-foreground/10 hover:text-primary-foreground transition-all w-full",
                    collapsed && "justify-center"
                  )}
                >
                  {collapsed ? <PanelLeft className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
                  {!collapsed && <span>Collapse</span>}
                </button>
              </TooltipTrigger>
              {collapsed && (
                <TooltipContent side="right" sideOffset={8}>
                  <p>Expand sidebar</p>
                </TooltipContent>
              )}
            </Tooltip>
          </div>


          {/* User menu */}
          <div className={cn(
            "border-t border-primary-foreground/10",
            collapsed ? "p-2" : "p-3"
          )}>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={cn(
                  "flex items-center gap-3 w-full rounded-xl text-sm font-sans text-primary-foreground/70 hover:bg-primary-foreground/10 hover:text-primary-foreground transition-all",
                  collapsed ? "justify-center p-2" : "px-3 py-2.5"
                )}>
                  <div className="relative shrink-0">
                    <Avatar
                      className="h-8 w-8 ring-2 ring-offset-1 ring-offset-primary"
                      style={{ ringColor: personaConfig.presetColor || "hsl(var(--accent))", "--tw-ring-color": personaConfig.presetColor || "hsl(var(--accent))" } as React.CSSProperties}
                    >
                      {profileAvatarUrl && <AvatarImage src={profileAvatarUrl} alt={profileName || ""} />}
                      <AvatarFallback className="bg-primary-foreground/15 text-primary-foreground text-[11px] font-semibold">
                        {profileInitials}
                      </AvatarFallback>
                    </Avatar>
                    {pendingSupportChatCount > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold leading-none text-destructive-foreground ring-2 ring-primary">
                        !
                      </span>
                    )}
                  </div>
                  {!collapsed && (
                    <>
                      <div className="min-w-0 flex-1 text-left">
                        {profileName && (
                          <p className="text-sm font-medium text-primary-foreground truncate">{profileName}</p>
                        )}
                        <p className="text-xs text-primary-foreground/50 truncate">{profileEmail}</p>
                      </div>
                      <ChevronUp className="w-4 h-4 shrink-0" />
                    </>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent side={collapsed ? "right" : "top"} align={collapsed ? "end" : "start"} className="w-56">
                {partnerMembership && (
                  <div className="px-2 py-1.5">
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white"
                      style={{ backgroundColor: partnerMembership.badge_color }}
                    >
                      <BadgeCheck className="w-3 h-3" /> {partnerMembership.badge_label}
                    </span>
                  </div>
                )}
                {role === "super_admin" && (
                  <DropdownMenuItem asChild>
                    <Link to="/super-admin" className="flex w-full items-center">
                      <Shield className="w-4 h-4 mr-2" />
                      <span className="flex-1">Super Admin Panel</span>
                      {pendingSupportChatCount > 0 && (
                        <span className="ml-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">
                          {pendingSupportChatCount > 99 ? "99+" : pendingSupportChatCount}
                        </span>
                      )}
                    </Link>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem asChild>
                  <Link to="/admin/settings">
                    <Settings className="w-4 h-4 mr-2" /> Settings
                  </Link>
                </DropdownMenuItem>
                {personaConfig.presetName !== "Paradigm" && (
                <DropdownMenuItem asChild>
                  <Link to="/admin/billing">
                    <CreditCard className="w-4 h-4 mr-2" /> Billing
                  </Link>
                </DropdownMenuItem>
                )}
                {pushNotifications.supported && (
                  <DropdownMenuItem onClick={pushNotifications.toggle} disabled={pushNotifications.loading}>
                    {pushNotifications.enabled ? (
                      <><BellOff className="w-4 h-4 mr-2" /> Disable Notifications</>
                    ) : (
                      <><Bell className="w-4 h-4 mr-2" /> Enable Notifications</>
                    )}
                  </DropdownMenuItem>
                )}
                {chatPresence.enabled && (
                  <DropdownMenuItem
                    onSelect={(e) => { e.preventDefault(); chatPresence.toggle(); }}
                  >
                    {chatPresence.status === "available" ? (
                      <><CircleDot className="w-4 h-4 mr-2 text-green-500" /> Live Chat: Available</>
                    ) : (
                      <><CircleSlash className="w-4 h-4 mr-2 text-muted-foreground" /> Live Chat: Away</>
                    )}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setTimeout(() => bugReportTrigger.current?.(), 300)}>
                  <LifeBuoy className="w-4 h-4 mr-2" /> Support
                </DropdownMenuItem>
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="w-4 h-4 mr-2" /> Sign Out
                </DropdownMenuItem>

              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </aside>

        {/* Mobile Full-Screen Menu */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden bg-primary text-primary-foreground flex flex-col animate-in fade-in-0 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-primary-foreground/10 shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <Avatar
                    className="h-9 w-9 ring-2 ring-offset-1 ring-offset-primary"
                    style={{ "--tw-ring-color": personaConfig.presetColor || "hsl(var(--accent))" } as React.CSSProperties}
                  >
                    {profileAvatarUrl && <AvatarImage src={profileAvatarUrl} alt={profileName || ""} />}
                    <AvatarFallback className="bg-primary-foreground/15 text-primary-foreground text-xs font-semibold">
                      {profileInitials}
                    </AvatarFallback>
                  </Avatar>
                  {pendingSupportChatCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold leading-none text-destructive-foreground ring-2 ring-primary">
                      !
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  {profileName && <p className="text-sm font-semibold text-primary-foreground truncate">{profileName}</p>}
                  <p className="text-[11px] text-primary-foreground/50 truncate">{profileEmail}</p>
                </div>
              </div>
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-2 rounded-full bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 pb-8">

              {/* Learn progress banner */}
              {learn.showInSidebar && (
                <div className="relative rounded-xl bg-gradient-to-br from-accent/20 to-primary-foreground/10 border border-primary-foreground/15 p-3.5">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      learn.dismiss();
                      toast("Training moved to Settings", {
                        description: "You can always access Learn from Settings → Learning.",
                        icon: <GraduationCap className="w-4 h-4" />,
                      });
                    }}
                    className="absolute top-2.5 right-2.5 text-primary-foreground/40 hover:text-primary-foreground/70 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <Link
                    to="/admin/learn"
                    onClick={() => setSidebarOpen(false)}
                    className="block"
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <GraduationCap className="w-4 h-4 text-accent shrink-0" />
                      <span className="text-sm font-semibold text-primary-foreground">Get Started</span>
                    </div>
                    <Progress value={learn.progressPct} className="h-1.5 mb-1.5 bg-primary-foreground/10" />
                    <p className="text-[10px] text-primary-foreground/50">{learn.completedCount}/{learn.totalLessons} lessons · {learn.progressPct}%</p>
                  </Link>
                </div>
              )}

              {/* 2-column nav grid */}
              <div className="grid grid-cols-2 gap-2.5">
                {navItems.map((item) => {
                  const active = item.end
                    ? location.pathname === item.to
                    : location.pathname.startsWith(item.to);
                  const notifyCount = "notifyKey" in item
                    ? item.notifyKey === "clients" ? unreadClientsCount
                    : item.notifyKey === "agreements" ? pendingAgreementsCount
                    : item.notifyKey === "appointments" ? upcomingAppointmentsCount
                    : conversationUnreadTotal
                    : 0;
                  const isLocked = shouldEnforceTiers && !subscription.loading && item.minTier
                    ? currentTierLevel < (TIER_LEVEL[item.minTier] ?? 0)
                    : false;

                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={cn(
                        "relative flex flex-col items-start gap-2 p-4 rounded-xl border transition-all active:scale-[0.97]",
                        isLocked
                          ? "border-primary-foreground/5 text-primary-foreground/25"
                          : active
                            ? "bg-primary-foreground/15 border-primary-foreground/20 text-primary-foreground shadow-sm"
                            : "border-primary-foreground/10 text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground"
                      )}
                    >
                      <item.icon className="w-6 h-6" />
                      <span className="text-sm font-medium leading-tight">{item.label}</span>
                      {isLocked && (
                        <Lock className="w-3.5 h-3.5 text-primary-foreground/20 absolute top-3 right-3" />
                      )}
                      {!isLocked && notifyCount > 0 && (
                        <span className="absolute top-2.5 right-2.5 min-w-[20px] h-[20px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
                          {notifyCount > 99 ? "99+" : notifyCount}
                        </span>
                      )}
                    </Link>
                  );
                })}

                {/* Support card */}
                <button
                  onClick={() => {
                    setSidebarOpen(false);
                    setTimeout(() => bugReportTrigger.current?.(), 300);
                  }}
                  className="flex flex-col items-start gap-2 p-4 rounded-xl border border-primary-foreground/10 text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground transition-all active:scale-[0.97] text-left"
                >
                  <LifeBuoy className="w-6 h-6" />
                  <span className="text-sm font-medium">Support</span>
                </button>
              </div>

              {/* Divider */}
              <div className="border-t border-primary-foreground/10" />

              {/* Bottom links */}
              <div className="space-y-0.5">
                {role === "super_admin" && (
                  <Link
                    to="/super-admin"
                    onClick={() => setSidebarOpen(false)}
                    className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground transition-colors"
                  >
                    <Shield className="w-5 h-5" />
                    <span className="flex-1">Super Admin Panel</span>
                    {pendingSupportChatCount > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">
                        {pendingSupportChatCount > 99 ? "99+" : pendingSupportChatCount}
                      </span>
                    )}
                  </Link>
                )}
                <Link
                  to="/admin/settings"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground transition-colors"
                >
                  <Settings className="w-5 h-5" />
                  Settings
                </Link>
                {personaConfig.presetName !== "Paradigm" && (
                <Link
                  to="/admin/billing"
                  onClick={() => setSidebarOpen(false)}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground transition-colors"
                >
                  <CreditCard className="w-5 h-5" />
                  Billing
                </Link>
                )}
                {pushNotifications.supported && (
                  <button
                    onClick={() => { pushNotifications.toggle(); setSidebarOpen(false); }}
                    disabled={pushNotifications.loading}
                    className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground transition-colors w-full text-left"
                  >
                    {pushNotifications.enabled ? <BellOff className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
                    {pushNotifications.enabled ? "Disable Notifications" : "Enable Notifications"}
                  </button>
                )}
                {chatPresence.enabled && (
                  <button
                    onClick={() => chatPresence.toggle()}
                    className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-primary-foreground/70 hover:bg-primary-foreground/5 hover:text-primary-foreground transition-colors w-full text-left"
                  >
                    {chatPresence.status === "available"
                      ? <CircleDot className="w-5 h-5 text-green-500" />
                      : <CircleSlash className="w-5 h-5" />}
                    {chatPresence.status === "available" ? "Live Chat: Available" : "Live Chat: Away"}
                  </button>
                )}
                <button
                  onClick={() => { signOut(); setSidebarOpen(false); }}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium text-destructive/80 hover:bg-destructive/10 hover:text-destructive transition-colors w-full text-left"
                >
                  <LogOut className="w-5 h-5" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main */}
        <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
          <PendingCheckoutBanner />
          <TrialBanner />
          <WhiteGloveBanner />
          {/* Trial Expired Lockout */}
          {!subscription.loading && !subscription.subscribed && !subscription.onTrial && role === "admin" && !location.pathname.startsWith("/admin/billing") ? (
            <div className="flex-1 flex items-center justify-center bg-background/95 backdrop-blur-sm">
              <div className="text-center max-w-md mx-auto px-6 py-12">
                <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-6">
                  <Lock className="w-8 h-8 text-destructive" />
                </div>
                <h1 className="text-2xl font-serif font-bold text-foreground mb-3">Your Trial Has Expired</h1>
                <p className="text-muted-foreground mb-6 text-sm leading-relaxed">
                  Your free trial period has ended. To continue using EventQuo and access all your data, please upgrade to a paid plan.
                </p>
                <div className="flex flex-col gap-3">
                  <Link
                    to="/admin/billing"
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-accent text-accent-foreground px-6 py-3 text-sm font-semibold hover:bg-accent/90 transition-colors"
                  >
                    <CreditCard className="w-4 h-4" />
                    Upgrade Now
                  </Link>
                  <button
                    onClick={signOut}
                    className="inline-flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors py-2"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            </div>
          ) : (
          <main className="flex-1 relative flex flex-col overflow-auto px-3 sm:px-6 lg:px-8 pb-20 sm:pb-6 lg:pb-8 [&:has(.conversations-full-bleed)]:pb-0 [&:has(.conversations-full-bleed)]:overflow-hidden [&:has(.calendar-full-bleed)]:!px-4 [&:has(.calendar-full-bleed)]:!pb-4">
            <Suspense fallback={<><TopLoadingBar /><div className="flex-1 bg-background" aria-hidden="true" /></>}>
              <Outlet />
            </Suspense>
          </main>
          )}
          <BugReportButton triggerRef={bugReportTrigger} />
          <SupportOnlinePill />
          {role === "super_admin" && <SuperAdminSupportAlert pendingChats={pendingSupportChats} />}

          {/* Mobile bottom navigation bar */}
          <div className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-primary border-t border-primary-foreground/10 flex items-center justify-around px-1 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {[
              { to: "/admin", icon: LayoutDashboard, label: "Dashboard", end: true },
              { to: "/admin/clients", icon: Users, label: "Contacts" },
              { to: "/admin/conversations", icon: MessageCircle, label: "Chat" },
              { to: "/admin/events", icon: CalendarCheck, label: "Events" },
            ].map((item) => {
              const active = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              const notifyCount = item.to === "/admin/clients" ? unreadClientsCount : 0;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 flex-1 py-1 rounded-xl transition-colors relative min-h-[48px]",
                    active
                      ? "text-primary-foreground"
                      : "text-primary-foreground/45"
                  )}
                >
                  <item.icon className={cn("w-6 h-6 transition-transform", active && "scale-110")} strokeWidth={active ? 2.2 : 1.8} />
                  <span className={cn("text-[10px] font-medium leading-none", active && "font-semibold")}>{item.label}</span>
                  {notifyCount > 0 && (
                    <span className="absolute top-0.5 right-[calc(50%-18px)] min-w-[16px] h-[16px] px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">
                      {notifyCount > 99 ? "99+" : notifyCount}
                    </span>
                  )}
                </Link>
              );
            })}
            <button
              onClick={() => setSidebarOpen(true)}
              className={cn(
                "flex flex-col items-center justify-center gap-1 flex-1 py-1 rounded-xl transition-colors min-h-[48px]",
                "text-primary-foreground/45"
              )}
            >
              <Menu className="w-6 h-6" strokeWidth={1.8} />
              <span className="text-[10px] font-medium leading-none">More</span>
            </button>
          </div>
        </div>
      </div>
    </TooltipProvider>
    </TwilioDeviceProvider>
  );
};

export default AdminLayout;
