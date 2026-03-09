import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import logoWhite from "@/assets/logo-eventquo-white.png";
import {
  Users, CalendarCheck, Building2, CreditCard, LogOut, Menu, LayoutDashboard, MessageCircle, UserPlus, Settings, FileText, ChevronUp, Bug, Shield, CheckSquare, Workflow,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import TrialBanner from "@/components/admin/TrialBanner";
import BugReportButton from "@/components/admin/BugReportButton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const allNavItems = [
  { to: "/admin", icon: LayoutDashboard, label: "Dashboard", end: true },
  { to: "/admin/todos", icon: CheckSquare, label: "To Do" },
  { to: "/admin/flows", icon: Workflow, label: "Task Flows" },
  { to: "/admin/clients", icon: Users, label: "Contacts", notifyKey: "clients" as const },
  { to: "/admin/vendors", icon: Building2, label: "Vendors" },
  { to: "/admin/events", icon: CalendarCheck, label: "Events" },
  { to: "/admin/staff", icon: UserPlus, label: "Staff" },
  { to: "/admin/forms", icon: FileText, label: "Forms" },
  { to: "/admin/payments", icon: CreditCard, label: "Payments" },
  { to: "/admin/messages", icon: MessageCircle, label: "Messages", notifyKey: "messages" as const },
];

const AdminLayout = () => {
  const { role, loading, signOut, user } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadClientsCount, setUnreadClientsCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const bugReportTrigger = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name, first_name, last_name, email").eq("id", user.id).single().then(({ data }) => {
      if (data) {
        setProfileName(data.full_name || [data.first_name, data.last_name].filter(Boolean).join(" ") || null);
        setProfileEmail(data.email || user.email || null);
      } else {
        setProfileEmail(user.email || null);
      }
    });
    // Fetch org logo
    const fetchOrgLogo = async () => {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (roleData?.org_id) {
        const { data: org } = await supabase
          .from("organizations")
          .select("logo_url, plan")
          .eq("id", roleData.org_id)
          .maybeSingle();
        // Only show custom logo for package_three plans
        if (org?.logo_url && ["package_three", "enterprise"].includes(org.plan || "")) {
          setOrgLogoUrl(org.logo_url);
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
    checkUnreadClients();
    checkUnreadMessages();
    checkUnreadSupport();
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
    return () => {
      supabase.removeChannel(clientsChannel);
      supabase.removeChannel(messagesChannel);
      supabase.removeChannel(supportChannel);
    };
  }, [adminOrgId]);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  if (role !== "admin" && role !== "super_admin") return <Navigate to="/dashboard" replace />;

  const navItems = allNavItems;

  return (
    <div className="h-screen flex bg-muted overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-primary text-primary-foreground flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen`}
      >
        <div className="p-6 border-b border-navy-light flex items-center justify-center">
          <img src={orgLogoUrl || logoWhite} alt="EventQuo" className="h-10" />
        </div>
        <nav className="flex-1 py-4 space-y-1 px-3">
          {navItems.map((item) => {
            const active = item.end
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans transition-colors ${
                  active
                    ? "bg-navy-light text-accent"
                    : "text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground"
                }`}
              >
                <item.icon className="w-4 h-4" />
                <span className="flex-1">{item.label}</span>
                {"notifyKey" in item && (() => {
                  const count = item.notifyKey === "clients" ? unreadClientsCount : (unreadMessagesCount + unreadSupportCount);
                  return count > 0 ? (
                    <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-accent text-accent-foreground text-[11px] font-semibold flex items-center justify-center">
                      {count > 99 ? "99+" : count}
                    </span>
                  ) : null;
                })()}
              </Link>
            );
          })}
          {/* Feedback — visible in sidebar on mobile */}
          <button
            onClick={() => {
              setSidebarOpen(false);
              setTimeout(() => bugReportTrigger.current?.(), 300);
            }}
            className="flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground transition-colors w-full lg:hidden"
          >
            <Bug className="w-4 h-4" />
            Feedback
          </button>
        </nav>
        <div className="p-3 border-t border-navy-light">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 px-4 py-2.5 w-full rounded-sm text-sm font-sans text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground transition-colors">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-accent/20 text-accent text-xs font-semibold">
                    {(profileName || profileEmail || "?").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 text-left">
                  {profileName && (
                    <p className="text-sm font-medium text-primary-foreground truncate">{profileName}</p>
                  )}
                  <p className="text-xs text-primary-foreground/50 truncate">{profileEmail}</p>
                </div>
                <ChevronUp className="w-4 h-4 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-56">
              {role === "super_admin" && (
                <DropdownMenuItem asChild>
                  <Link to="/super-admin" onClick={() => setSidebarOpen(false)}>
                    <Shield className="w-4 h-4 mr-2" /> Super Admin Panel
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link to="/admin/settings" onClick={() => setSidebarOpen(false)}>
                  <Settings className="w-4 h-4 mr-2" /> Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/admin/billing" onClick={() => setSidebarOpen(false)}>
                  <CreditCard className="w-4 h-4 mr-2" /> Billing
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={signOut}>
                <LogOut className="w-4 h-4 mr-2" /> Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <TrialBanner />
        <button
          onClick={() => setSidebarOpen(true)}
          className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:bg-navy-light transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <main className="flex-1 overflow-auto px-3 sm:px-6 lg:px-8 pb-3 sm:pb-6 lg:pb-8">
          <Outlet />
        </main>
        <BugReportButton triggerRef={bugReportTrigger} />
      </div>
    </div>
  );
};

export default AdminLayout;
