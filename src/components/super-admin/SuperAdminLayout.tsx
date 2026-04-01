import FullPageLoader from "@/components/FullPageLoader";
import { registerPWAIfAdmin } from "@/lib/registerPWA";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  Users, BarChart3, CreditCard, LogOut, Menu, Zap, TrendingUp, Headphones, Megaphone, FlaskConical, ShieldCheck, Bug, FileText, GraduationCap, BookOpen, ChevronRight, Settings, Link2,
} from "lucide-react";
import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";

interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  end?: boolean;
  color: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: "",
    items: [
      { to: "/super-admin", icon: BarChart3, label: "Overview", end: true, color: "bg-blue-500" },
      { to: "/super-admin/subscriptions", icon: CreditCard, label: "Subscriptions", color: "bg-purple-500" },
      { to: "/super-admin/team", icon: ShieldCheck, label: "Super Admins", color: "bg-indigo-500" },
    ],
  },
  {
    title: "Site Health",
    items: [
      { to: "/super-admin/form-attempts", icon: FileText, label: "Form Pulse", color: "bg-teal-500" },
      { to: "/super-admin/users", icon: Users, label: "Registered Users", color: "bg-amber-500" },
      { to: "/super-admin/beta-testers", icon: FlaskConical, label: "Beta Testers", color: "bg-cyan-500" },
      { to: "/super-admin/bugs", icon: Bug, label: "Bugs & Suggestions", color: "bg-red-500" },
    ],
  },
  {
    title: "Site Communication",
    items: [
      { to: "/super-admin/support", icon: Headphones, label: "Support", color: "bg-rose-500" },
      { to: "/super-admin/learning", icon: GraduationCap, label: "Learning", color: "bg-emerald-500" },
      { to: "/super-admin/memos", icon: Megaphone, label: "Memos", color: "bg-orange-500" },
      { to: "/super-admin/help-center", icon: BookOpen, label: "Help Center", color: "bg-sky-500" },
    ],
  },
  {
    title: "Referral Program",
    items: [
      { to: "/super-admin/referrals", icon: Link2, label: "Referrers", color: "bg-emerald-500" },
      { to: "/super-admin/referral-settings", icon: Settings, label: "Referral Settings", color: "bg-teal-500" },
    ],
  },
  {
    title: "Configuration",
    items: [
      { to: "/super-admin/settings", icon: Settings, label: "Site Settings", color: "bg-gray-500" },
    ],
  },
];

const useUnreadSupportCount = () => {
  const [count, setCount] = useState(0);

  const fetchCount = useCallback(async () => {
    const [{ count: supportCount }, { count: chatCount }] = await Promise.all([
      supabase
        .from("support_messages")
        .select("*", { count: "exact", head: true })
        .eq("read", false)
        .eq("sender_role", "admin"),
      supabase
        .from("chat_messages")
        .select("*", { count: "exact", head: true })
        .eq("read", false)
        .eq("sender_role", "client"),
    ]);
    setCount((supportCount || 0) + (chatCount || 0));
  }, []);

  useEffect(() => {
    fetchCount();
    const ch1 = supabase
      .channel("sa-unread-support")
      .on("postgres_changes", { event: "*", schema: "public", table: "support_messages" }, () => fetchCount())
      .subscribe();
    const ch2 = supabase
      .channel("sa-unread-chat")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages" }, () => fetchCount())
      .subscribe();
    return () => { supabase.removeChannel(ch1); supabase.removeChannel(ch2); };
  }, [fetchCount]);

  return count;
};

const SuperAdminLayout = () => {
  const { role, loading, signOut } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const unreadCount = useUnreadSupportCount();

  // Auto-open groups that contain the active route
  const activeGroupIndices = useMemo(() => {
    const set = new Set<number>();
    navGroups.forEach((group, gi) => {
      if (!group.title) { set.add(gi); return; } // ungrouped always open
      group.items.forEach((item) => {
        const active = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);
        if (active) set.add(gi);
      });
    });
    return set;
  }, [location.pathname]);

  const [openGroups, setOpenGroups] = useState<Set<number>>(activeGroupIndices);

  // Ensure the active group is always open on route change
  useEffect(() => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      activeGroupIndices.forEach((i) => next.add(i));
      return next;
    });
  }, [activeGroupIndices]);

  const toggleGroup = (gi: number) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(gi)) next.delete(gi);
      else next.add(gi);
      return next;
    });
  };

  useEffect(() => { registerPWAIfAdmin(); }, []);

  if (loading) return <FullPageLoader />;
  if (role !== "super_admin") return <Navigate to="/dashboard" replace />;

  const renderNavItem = (item: NavItem) => {
    const active = item.end
      ? location.pathname === item.to
      : location.pathname.startsWith(item.to);
    const badge = item.to === "/super-admin/support" && unreadCount > 0 ? unreadCount : null;
    return (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => setSidebarOpen(false)}
        className={`flex items-center gap-3 px-4 py-2.5 rounded text-sm font-sans transition-colors ${
          active
            ? "bg-[hsl(210,100%,55%,0.15)] text-[hsl(210,100%,65%)]"
            : "text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)] hover:text-[hsl(220,10%,85%)]"
        }`}
      >
        <div className={`w-7 h-7 rounded-full ${item.color} flex items-center justify-center shrink-0`}>
          <item.icon className="w-3.5 h-3.5 text-white" />
        </div>
        <span className="flex-1">{item.label}</span>
        {badge && (
          <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-semibold flex items-center justify-center">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="h-screen flex overflow-hidden bg-[hsl(220,15%,10%)]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[hsl(220,15%,13%)] text-[hsl(220,10%,85%)] flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen border-r border-[hsl(220,15%,20%)]`}
      >
        <div className="p-6 border-b border-[hsl(220,15%,20%)] flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-[hsl(210,100%,55%)] flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="text-sm font-semibold text-white tracking-wide">EventQuo</span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-[hsl(210,100%,55%)] font-semibold">
              Platform
            </span>
          </div>
        </div>

        <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
          {navGroups.map((group, gi) => {
            const isCollapsible = !!group.title;
            const isOpen = openGroups.has(gi);

            return (
              <div key={gi} className={gi > 0 ? "mt-3" : ""}>
                {isCollapsible ? (
                  <button
                    onClick={() => toggleGroup(gi)}
                    className="flex items-center gap-2 w-full px-4 py-2 rounded text-[11px] uppercase tracking-[0.12em] font-semibold text-[hsl(220,10%,50%)] hover:text-[hsl(220,10%,70%)] hover:bg-[hsl(220,15%,16%)] transition-colors"
                  >
                    <ChevronRight
                      className={`w-3 h-3 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}
                    />
                    <span>{group.title}</span>
                  </button>
                ) : null}
                <div
                  className={`space-y-0.5 overflow-hidden transition-all duration-200 ${
                    isCollapsible && !isOpen ? "max-h-0 opacity-0" : "max-h-[500px] opacity-100"
                  } ${isCollapsible ? "mt-1" : ""}`}
                >
                  {group.items.map(renderNavItem)}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[hsl(220,15%,20%)] space-y-1">
          <Link
            to="/admin"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-3 px-4 py-2.5 rounded text-sm font-sans text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)] hover:text-[hsl(220,10%,85%)] transition-colors"
          >
            <TrendingUp className="w-4 h-4" /> Admin Panel
          </Link>
          <button
            onClick={signOut}
            className="flex items-center gap-3 px-4 py-2.5 rounded text-sm font-sans text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)] hover:text-[hsl(220,10%,85%)] transition-colors w-full"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <button
          onClick={() => setSidebarOpen(true)}
          className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full bg-[hsl(210,100%,55%)] text-white shadow-lg flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>
        <main className="flex-1 overflow-auto p-3 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default SuperAdminLayout;
