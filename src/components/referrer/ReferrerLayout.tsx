import FullPageLoader from "@/components/FullPageLoader";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  BarChart3, LogOut, Menu, Link2, DollarSign, FileText, Zap,
} from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

const navItems = [
  { to: "/referrer", icon: BarChart3, label: "Dashboard", end: true },
  { to: "/referrer/referrals", icon: Link2, label: "Referrals" },
  { to: "/referrer/payouts", icon: DollarSign, label: "Payouts" },
  { to: "/referrer/agreement", icon: FileText, label: "Agreement" },
];

const ReferrerLayout = () => {
  const { role, loading, user, signOut } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [referrerCheck, setReferrerCheck] = useState<"loading" | "allowed" | "denied">("loading");

  useEffect(() => {
    if (loading) return;
    if (role === "super_admin") {
      setReferrerCheck("allowed");
      return;
    }
    if (role === "referrer") {
      setReferrerCheck("allowed");
      return;
    }
    // Also check if user's email is in the referrers table (manually added)
    if (user?.email) {
      supabase
        .from("referrers")
        .select("id")
        .eq("email", user.email)
        .maybeSingle()
        .then(({ data }) => {
          setReferrerCheck(data ? "allowed" : "denied");
        });
    } else {
      setReferrerCheck("denied");
    }
  }, [loading, role, user]);

  if (loading || referrerCheck === "loading") return <FullPageLoader />;
  if (referrerCheck === "denied") return <Navigate to="/dashboard" replace />;

  return (
    <div className="h-screen flex overflow-hidden bg-[hsl(220,15%,10%)]">
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-[hsl(220,15%,13%)] text-[hsl(220,10%,85%)] flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen border-r border-[hsl(220,15%,20%)]`}
      >
        <div className="p-5 border-b border-[hsl(220,15%,20%)] flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-emerald-500 flex items-center justify-center">
            <Link2 className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="text-sm font-semibold text-white tracking-wide">EventQuo</span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-emerald-400 font-semibold">Referral</span>
          </div>
        </div>

        <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
          {navItems.map((item) => {
            const active = item.end
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 rounded text-sm transition-colors ${
                  active
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "text-[hsl(220,10%,60%)] hover:bg-[hsl(220,15%,18%)] hover:text-[hsl(220,10%,85%)]"
                }`}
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
          className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full bg-emerald-500 text-white shadow-lg flex items-center justify-center"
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

export default ReferrerLayout;
