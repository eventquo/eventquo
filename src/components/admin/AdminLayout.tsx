import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import {
  Users, CalendarCheck, Building2, CreditCard, LogOut, Home, Menu, X, LayoutDashboard, MessageCircle, UserCog, UserPlus, Receipt, Settings,
} from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import TrialBanner from "@/components/admin/TrialBanner";

const navItems = [
  { to: "/admin", icon: LayoutDashboard, label: "Dashboard", end: true },
  { to: "/admin/clients", icon: Users, label: "Contacts", notifyKey: "clients" as const },
  { to: "/admin/trips", icon: CalendarCheck, label: "Events" },
  { to: "/admin/vendors", icon: Building2, label: "Vendors" },
  { to: "/admin/payments", icon: CreditCard, label: "Payments" },
  { to: "/admin/messages", icon: MessageCircle, label: "Messages", notifyKey: "messages" as const },
];

const AdminLayout = () => {
  const { role, loading, signOut } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [hasUnreadClients, setHasUnreadClients] = useState(false);
  const [hasUnreadMessages, setHasUnreadMessages] = useState(false);

  useEffect(() => {
    const checkUnreadClients = async () => {
      const { count } = await supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false);
      setHasUnreadClients((count ?? 0) > 0);
    };
    const checkUnreadMessages = async () => {
      const { count } = await supabase
        .from("chat_messages")
        .select("id", { count: "exact", head: true })
        .eq("read", false)
        .eq("sender_role", "client");
      setHasUnreadMessages((count ?? 0) > 0);
    };
    checkUnreadClients();
    checkUnreadMessages();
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
    return () => {
      supabase.removeChannel(clientsChannel);
      supabase.removeChannel(messagesChannel);
    };
  }, []);

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  if (role !== "admin" && role !== "super_admin") return <Navigate to="/dashboard" replace />;

  return (
    <div className="h-screen flex bg-muted overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-primary text-primary-foreground flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen`}
      >
        <div className="p-6 border-b border-navy-light flex items-center justify-center gap-2">
          <div className="w-8 h-8 rounded-sm bg-accent flex items-center justify-center">
            <span className="text-accent-foreground font-serif font-bold text-lg">E</span>
          </div>
          <span className="text-lg font-serif font-semibold text-cream">EventFlow</span>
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
                {item.label}
                {"notifyKey" in item && ((item.notifyKey === "clients" && hasUnreadClients) || (item.notifyKey === "messages" && hasUnreadMessages)) && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-accent" />
                )}
              </Link>
            );
          })}
        </nav>
        <div className="p-3 border-t border-navy-light space-y-1">
          <Link
            to="/admin/billing"
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans transition-colors ${
              location.pathname === "/admin/billing"
                ? "bg-navy-light text-accent"
                : "text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground"
            }`}
          >
            <Receipt className="w-4 h-4" /> Billing
          </Link>
          <Link
            to="/admin/settings"
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans transition-colors ${
              location.pathname === "/admin/settings"
                ? "bg-navy-light text-accent"
                : "text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground"
            }`}
          >
            <Settings className="w-4 h-4" /> Settings
          </Link>
          <Link
            to="/admin/profile"
            onClick={() => setSidebarOpen(false)}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans transition-colors ${
              location.pathname === "/admin/profile"
                ? "bg-navy-light text-accent"
                : "text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground"
            }`}
          >
            <UserCog className="w-4 h-4" /> My Profile
          </Link>
          <Link
            to="/"
            className="flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground transition-colors"
          >
            <Home className="w-4 h-4" /> View Website
          </Link>
          <button
            onClick={signOut}
            className="flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground transition-colors w-full"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <TrialBanner />
        <button
          onClick={() => setSidebarOpen(true)}
          className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:bg-navy-light transition-colors"
        >
          <Menu className="w-5 h-5" />
        </button>
        <main className={`flex-1 overflow-auto ${location.pathname === "/admin/messages" ? "" : "p-3 sm:p-6 lg:p-8"}`}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
