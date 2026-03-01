import { Link, Outlet, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { CalendarCheck, Receipt, LogOut, UserCog, FileText, ChevronDown } from "lucide-react";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import logoWhite from "@/assets/logo-white-transparent.png";
import tripHeroBg from "@/assets/trip-hero-bg.jpg";

const navItems = [
  { to: "/portal", icon: CalendarCheck, label: "My Events", end: true },
  { to: "/portal/invoices", icon: Receipt, label: "My Invoices" },
  { to: "/portal/agreements", icon: FileText, label: "My Agreements" },
];

const ClientLayout = () => {
  const { user, role, loading, signOut } = useAuth();
  const location = useLocation();
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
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
  }, [user]);

  if (loading)
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  if (!user) return <Navigate to="/auth" replace />;
  if (role === "admin") return <Navigate to="/admin" replace />;
  if (role === "super_admin") return <Navigate to="/super-admin" replace />;
  if (role === "vendor") return <Navigate to="/vendor-portal" replace />;

  const initials = (profileName || profileEmail || "?").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-muted">
      {/* Hero Header */}
      <header className="relative">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${tripHeroBg})` }}
        />
        <div className="absolute inset-0 bg-primary/60" />
        <div className="absolute inset-0 bg-gradient-to-b from-primary/30 to-primary/80" />

        <div className="relative z-10 container mx-auto px-4 sm:px-6">
          {/* Top row: logo + user badge */}
          <div className="flex items-center justify-between pt-6 pb-4">
            <img src={logoWhite} alt="Logo" className="h-8 sm:h-10" />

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
                <DropdownMenuItem asChild>
                  <Link to="/portal/profile">
                    <UserCog className="w-4 h-4 mr-2" /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="w-4 h-4 mr-2" /> Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Navigation tabs */}
          <nav className="flex gap-1 pb-0 -mb-px">
            {navItems.map((item) => {
              const active = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-2 px-4 py-2.5 text-sm font-sans font-medium rounded-t-md transition-colors ${
                    active
                      ? "bg-muted text-foreground"
                      : "text-white/70 hover:text-white hover:bg-white/10"
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{item.label}</span>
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

export default ClientLayout;
