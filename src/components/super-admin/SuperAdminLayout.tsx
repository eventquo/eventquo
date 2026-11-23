import FullPageLoader from "@/components/FullPageLoader";
import { registerPWAIfAdmin } from "@/lib/registerPWA";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  Users, BarChart3, CreditCard, LogOut, Menu, X, Zap, TrendingUp, Headphones, Megaphone,
  FlaskConical, ShieldCheck, Bug, FileText, GraduationCap, BookOpen, ChevronRight, Settings, Link2,
  LayoutDashboard, MoreHorizontal, MessageSquare, Building2, PenSquare, Sparkles, Ticket, Receipt,
} from "lucide-react";
import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import eventquoLogoWhite from "@/assets/eventquo-logo-white.png.asset.json";
import { usePendingSupportChats } from "@/hooks/usePendingSupportChats";
import SuperAdminSupportAlert from "@/components/super-admin/SuperAdminSupportAlert";
import { useDesktopChatNotifications } from "@/hooks/useDesktopChatNotifications";


interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  end?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: "",
    items: [
      { to: "/super-admin", icon: BarChart3, label: "Overview", end: true },
      { to: "/super-admin/subscriptions", icon: CreditCard, label: "Subscriptions" },
      { to: "/super-admin/billing", icon: Receipt, label: "Payments & Refunds" },
      { to: "/super-admin/white-glove", icon: Sparkles, label: "White Glove" },
      { to: "/super-admin/team", icon: ShieldCheck, label: "Super Admins" },
    ],
  },
  {
    title: "Site Health",
    items: [
      { to: "/super-admin/form-attempts", icon: FileText, label: "Form Pulse" },
      { to: "/super-admin/users", icon: Users, label: "Registered Users" },
      { to: "/super-admin/beta-testers", icon: FlaskConical, label: "Beta Testers" },
      { to: "/super-admin/bugs", icon: Bug, label: "Bugs & Suggestions" },
    ],
  },
  {
    title: "Marketing",
    items: [
      { to: "/super-admin/blog", icon: PenSquare, label: "Blog" },
    ],
  },
  {
    title: "Communications",
    items: [
      { to: "/super-admin/support", icon: Headphones, label: "Support" },
      { to: "/super-admin/tickets", icon: Ticket, label: "Tickets" },
      { to: "/super-admin/learning", icon: GraduationCap, label: "Learning" },
      { to: "/super-admin/memos", icon: Megaphone, label: "Memos" },
      { to: "/super-admin/help-center", icon: BookOpen, label: "Help Center" },
    ],
  },
  {
    title: "Referrals",
    items: [
      { to: "/super-admin/referrals", icon: Link2, label: "Referrers" },
      { to: "/super-admin/partners", icon: Sparkles, label: "Partners" },
      { to: "/super-admin/referral-settings", icon: Settings, label: "Settings" },
    ],
  },
  {
    title: "Configuration",
    items: [
      { to: "/super-admin/settings", icon: Settings, label: "Site Settings" },
    ],
  },
];



// Bottom tab bar items for mobile
const bottomTabs: NavItem[] = [
  { to: "/super-admin", icon: LayoutDashboard, label: "Overview", end: true },
  { to: "/super-admin/support", icon: MessageSquare, label: "Support" },
  { to: "/super-admin/subscriptions", icon: CreditCard, label: "Billing" },
  { to: "/super-admin/users", icon: Users, label: "Users" },
];

const useUnreadWebsiteChatCount = () => {
  const [count, setCount] = useState(0);

  const fetchCount = useCallback(async () => {
    const { count: chatCount } = await supabase
      .from("chat_messages")
      .select("*", { count: "exact", head: true })
      .eq("read", false)
      .eq("sender_role", "client");
    setCount(chatCount || 0);
  }, []);

  useEffect(() => {
    fetchCount();
    const ch = supabase
      .channel("sa-unread-chat")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchCount())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [fetchCount]);

  return count;
};

const SuperAdminLayout = () => {
  const { user, role, loading, signOut } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const unreadWebsiteChatCount = useUnreadWebsiteChatCount();
  const { pendingChats: pendingSupportChats, count: pendingSupportChatCount } = usePendingSupportChats({ enabled: role === "super_admin" });
  useDesktopChatNotifications();
  const unreadCount = unreadWebsiteChatCount + pendingSupportChatCount;

  const activeGroupIndices = useMemo(() => {
    const set = new Set<number>();
    navGroups.forEach((group, gi) => {
      if (!group.title) { set.add(gi); return; }
      group.items.forEach((item) => {
        const active = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);
        if (active) set.add(gi);
      });
    });
    return set;
  }, [location.pathname]);

  const [openGroups, setOpenGroups] = useState<Set<number>>(activeGroupIndices);

  useEffect(() => {
    // Only keep active group open (accordion behavior)
    setOpenGroups(new Set([0, ...activeGroupIndices])); // always keep ungrouped (index 0) open
  }, [activeGroupIndices]);

  const toggleGroup = (gi: number) => {
    setOpenGroups((prev) => {
      if (prev.has(gi)) {
        // Close it (but keep ungrouped open)
        const next = new Set([0]);
        return next;
      }
      // Open only this one (accordion: close others)
      return new Set([0, gi]);
    });
  };

  useEffect(() => { registerPWAIfAdmin(); }, []);
  useEffect(() => { setSidebarOpen(false); setMoreMenuOpen(false); }, [location.pathname]);

  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (role !== "super_admin") return <Navigate to="/auth" replace />;

  const isActive = (item: NavItem) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);

  const renderNavItem = (item: NavItem) => {
    const active = isActive(item);
    const badge = item.to === "/super-admin/support" && unreadCount > 0 ? unreadCount : null;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => { setSidebarOpen(false); setMoreMenuOpen(false); }}
        className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 ${
          active
            ? "bg-white/[0.08] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
            : "text-white/50 hover:bg-white/[0.04] hover:text-white/80"
        }`}
      >
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-200 ${
          active
            ? "bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/25"
            : "bg-white/[0.06] group-hover:bg-white/[0.1]"
        }`}>
          <item.icon className={`w-4 h-4 ${active ? "text-white" : "text-white/60 group-hover:text-white/80"}`} />
        </div>
        <span className="flex-1 truncate">{item.label}</span>
        {badge && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-lg shadow-red-500/30">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="super-admin-root h-screen flex overflow-hidden bg-[#0a0e1a]">
      {/* ─── Desktop Sidebar ─── */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[260px] flex flex-col transition-transform duration-300 ease-out lg:translate-x-0 lg:static lg:h-screen ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{
          background: "linear-gradient(180deg, rgba(15,19,35,0.95) 0%, rgba(10,14,26,0.98) 100%)",
          backdropFilter: "blur(20px)",
          borderRight: "1px solid rgba(255,255,255,0.06)",
        }}
      >
        {/* Logo */}
        <div className="px-5 py-5 flex items-center gap-3">
          <img src={eventquoLogoWhite.url} alt="EventQuo" className="h-7 w-auto object-contain" />
          <span className="text-[9px] uppercase tracking-[0.2em] bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent font-bold">
            Platform
          </span>

          {/* Mobile close */}
          <button onClick={() => setSidebarOpen(false)} className="ml-auto lg:hidden p-1.5 rounded-lg hover:bg-white/10 text-white/50">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-2 px-3 overflow-y-auto space-y-1 scrollbar-thin scrollbar-thumb-white/10">
          {navGroups.map((group, gi) => {
            const isCollapsible = !!group.title;
            const isOpen = openGroups.has(gi);

            return (
              <div key={gi} className={gi > 0 ? "pt-3" : ""}>
                {isCollapsible && (
                  <>
                    <div className="mx-3 mb-2 border-t border-white/[0.04]" />
                    <button
                      onClick={() => toggleGroup(gi)}
                      className="flex items-center gap-2 w-full px-3 py-1.5 rounded-lg text-[10px] uppercase tracking-[0.15em] font-bold text-white/30 hover:text-white/50 transition-colors"
                    >
                      <ChevronRight
                        className={`w-3 h-3 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}
                      />
                      <span>{group.title}</span>
                    </button>
                  </>
                )}
                <div
                  className={`space-y-0.5 overflow-hidden transition-all duration-300 ${
                    isCollapsible && !isOpen ? "max-h-0 opacity-0" : "max-h-[500px] opacity-100"
                  } ${isCollapsible ? "mt-1" : ""}`}
                >
                  {group.items.map(renderNavItem)}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-3 space-y-0.5" style={{ borderTop: "1px solid rgba(255,255,255,0.04)" }}>
          <Link
            to="/admin"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium text-white/40 hover:bg-white/[0.04] hover:text-white/70 transition-all"
          >
            <TrendingUp className="w-4 h-4" /> Admin Panel
          </Link>
          <button
            onClick={signOut}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium text-white/40 hover:bg-white/[0.04] hover:text-white/70 transition-all w-full"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Sidebar overlay (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ─── Mobile "More" overlay ─── */}
      {moreMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMoreMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="absolute bottom-0 left-0 right-0 max-h-[80vh] overflow-y-auto rounded-t-2xl p-4 pb-24 animate-in slide-in-from-bottom duration-300"
            style={{
              background: "linear-gradient(180deg, rgba(15,19,35,0.98) 0%, rgba(10,14,26,1) 100%)",
              borderTop: "1px solid rgba(255,255,255,0.08)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4" />
            <div className="grid grid-cols-3 gap-2">
              {navGroups.flatMap((g) => g.items)
                .filter((item) => !bottomTabs.some((t) => t.to === item.to))
                .map((item) => {
                  const active = isActive(item);
                  const badge = item.to === "/super-admin/support" && unreadCount > 0 ? unreadCount : null;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMoreMenuOpen(false)}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl text-center transition-all ${
                        active
                          ? "bg-white/[0.08] text-white"
                          : "text-white/50 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        active
                          ? "bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/25"
                          : "bg-white/[0.06]"
                      }`}>
                        <item.icon className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-medium leading-tight">{item.label}</span>
                      {badge && (
                        <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                          {badge > 99 ? "99+" : badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
            </div>
            <div className="mt-4 pt-4 space-y-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
              <Link
                to="/admin"
                onClick={() => setMoreMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/50 hover:bg-white/[0.04]"
              >
                <TrendingUp className="w-4 h-4" /> Admin Panel
              </Link>
              <button
                onClick={() => { setMoreMenuOpen(false); signOut(); }}
                className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm text-white/50 hover:bg-white/[0.04] w-full"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Main Content ─── */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        {/* Mobile top bar */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl hover:bg-white/[0.06] text-white/60"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
              <Zap className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-sm font-bold text-white">EventQuo</span>
          </div>
          <div className="w-9" /> {/* spacer */}
        </header>

        <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8">
          <Outlet />
        </main>
        <SuperAdminSupportAlert pendingChats={pendingSupportChats} />

        {/* ─── Mobile Bottom Tab Bar ─── */}
        <nav
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around px-2 py-1"
          style={{
            background: "linear-gradient(180deg, rgba(10,14,26,0.95) 0%, rgba(10,14,26,1) 100%)",
            backdropFilter: "blur(20px)",
            borderTop: "1px solid rgba(255,255,255,0.06)",
            paddingBottom: "env(safe-area-inset-bottom, 8px)",
          }}
        >
          {bottomTabs.map((tab) => {
            const active = isActive(tab);
            const badge = tab.to === "/super-admin/support" && unreadCount > 0 ? unreadCount : null;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`relative flex flex-col items-center gap-0.5 py-2 px-3 rounded-xl transition-all ${
                  active ? "text-blue-400" : "text-white/40"
                }`}
              >
                <div className={`p-1.5 rounded-xl transition-all ${active ? "bg-blue-500/15" : ""}`}>
                  <tab.icon className="w-5 h-5" />
                </div>
                <span className="text-[10px] font-medium">{tab.label}</span>
                {badge && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </Link>
            );
          })}
          {/* More button */}
          <button
            onClick={() => setMoreMenuOpen(true)}
            className={`relative flex flex-col items-center gap-0.5 py-2 px-3 rounded-xl transition-all ${
              moreMenuOpen ? "text-blue-400" : "text-white/40"
            }`}
          >
            <div className="p-1.5">
              <MoreHorizontal className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-medium">More</span>
          </button>
        </nav>
      </div>
    </div>
  );
};

export default SuperAdminLayout;
