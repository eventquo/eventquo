import FullPageLoader from "@/components/FullPageLoader";
import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import logoWhite from "@/assets/logo-eventquo-white.png";
import {
  CalendarCheck, LogOut, Menu, LayoutDashboard, ChevronUp, HandCoins, User, Megaphone, FileText,
} from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const navItems = [
  { to: "/staff", icon: LayoutDashboard, label: "Dashboard", end: true },
  { to: "/staff/events", icon: CalendarCheck, label: "My Events", end: false },
  { to: "/staff/shifts", icon: HandCoins, label: "Open Shifts", end: true },
  { to: "/staff/communications", icon: Megaphone, label: "Communications", end: true },
  { to: "/staff/documents", icon: FileText, label: "Documents", end: true },
  { to: "/staff/profile", icon: User, label: "My Profile", end: true },
];

const StaffLayout = () => {
  const { role, loading, signOut, user } = useAuth();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgBrandColor, setOrgBrandColor] = useState<string | null>(null);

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
    const fetchOrgLogo = async () => {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "staff")
        .maybeSingle();
      if (roleData?.org_id) {
        const { data: org } = await supabase
          .from("organizations")
          .select("logo_url, brand_color")
          .eq("id", roleData.org_id)
          .maybeSingle();
        if (org?.logo_url) setOrgLogoUrl(org.logo_url);
        if ((org as any)?.brand_color) setOrgBrandColor((org as any).brand_color);
      }
    };
    fetchOrgLogo();
  }, [user]);

  if (loading) return <FullPageLoader />;
  if (role !== "staff") return <Navigate to="/dashboard" replace />;

  return (
    <div className="h-screen flex bg-muted overflow-hidden">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-primary text-primary-foreground flex flex-col transition-transform lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen`}
        style={orgBrandColor ? { backgroundColor: orgBrandColor } : undefined}
      >
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:static lg:h-screen`}
      >
        <div className="p-6 border-b border-navy-light flex items-center justify-center">
          <img src={orgLogoUrl || logoWhite} alt="EventQuo" className="h-10" />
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
                className={`flex items-center gap-3 px-4 py-2.5 rounded-sm text-sm font-sans transition-colors ${
                  active
                    ? "bg-navy-light text-accent"
                    : "text-primary-foreground/70 hover:bg-navy-light hover:text-primary-foreground"
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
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
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <button
          onClick={() => setSidebarOpen(true)}
          className="fixed bottom-6 right-6 z-30 lg:hidden w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:bg-navy-light transition-colors"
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

export default StaffLayout;
