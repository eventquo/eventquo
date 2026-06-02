import FullPageLoader from "@/components/FullPageLoader";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Sparkles, LogOut, Menu, Users, GraduationCap, LayoutDashboard, LifeBuoy } from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

const navItems = [
  { to: "/partner", icon: LayoutDashboard, label: "Dashboard", end: true },
  { to: "/partner/members", icon: Users, label: "Members" },
  { to: "/partner/students", icon: GraduationCap, label: "Students" },
  { to: "/partner/support", icon: LifeBuoy, label: "Support" },
];

interface PartnerInfo {
  id: string;
  name: string;
  badge_label: string;
  badge_color: string;
  students_portal_enabled: boolean;
}

const PartnerPortalLayout = () => {
  const { loading, user, signOut } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [check, setCheck] = useState<"loading" | "allowed" | "denied">("loading");
  const [partner, setPartner] = useState<PartnerInfo | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) { setCheck("denied"); return; }
    (async () => {
      const { data: link } = await supabase
        .from("partner_users" as any)
        .select("partner_id")
        .eq("user_id", user.id)
        .maybeSingle();
      const partnerId = (link as any)?.partner_id;
      if (!partnerId) { setCheck("denied"); return; }
      const { data: p } = await supabase
        .from("partners" as any)
        .select("id,name,badge_label,badge_color,students_portal_enabled")
        .eq("id", partnerId)
        .maybeSingle();
      setPartner((p as unknown) as PartnerInfo);
      setCheck("allowed");
    })();
  }, [loading, user]);

  if (loading || check === "loading") return <FullPageLoader />;
  if (check === "denied") return <Navigate to="/dashboard" replace />;

  const visibleNav = navItems.filter((i) => i.to !== "/partner/students" || partner?.students_portal_enabled);

  return (
    <div className="h-screen flex overflow-hidden bg-[hsl(220,15%,10%)]">
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[hsl(220,15%,13%)] text-[hsl(220,10%,85%)] flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen border-r border-[hsl(220,15%,20%)]`}
      >
        <div className="p-5 border-b border-[hsl(220,15%,20%)] flex items-center gap-2">
          <div
            className="w-8 h-8 rounded flex items-center justify-center"
            style={{ backgroundColor: partner?.badge_color || "#7c3aed" }}
          >
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <span className="text-sm font-semibold text-white tracking-wide truncate block">{partner?.name || "Partner"}</span>
            <span className="block text-[10px] uppercase tracking-[0.2em] font-semibold" style={{ color: partner?.badge_color || "#a78bfa" }}>
              Partner Portal
            </span>
          </div>
        </div>

        <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
          {visibleNav.map((item) => {
            const active = item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded text-sm transition-colors ${
                  active
                    ? "bg-white/10 text-white"
                    : "text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)] hover:text-[hsl(220,10%,85%)]"
                }`}
                style={active ? { color: partner?.badge_color || "#a78bfa" } : undefined}
              >
                <item.icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[hsl(220,15%,20%)]">
          <button
            onClick={signOut}
            className="flex items-center gap-3 px-4 py-2.5 rounded text-sm text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)] hover:text-[hsl(220,10%,85%)] transition-colors w-full"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0">
        <button
          onClick={() => setSidebarOpen(true)}
          className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full text-white shadow-lg flex items-center justify-center"
          style={{ backgroundColor: partner?.badge_color || "#7c3aed" }}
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

export default PartnerPortalLayout;
