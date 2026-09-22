import FullPageLoader from "@/components/FullPageLoader";
import { Link, Outlet, useLocation, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { CalendarCheck, LogOut, ChevronDown, MessageCircle, LifeBuoy } from "lucide-react";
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

const navItems = [
  { to: "/company-portal", icon: CalendarCheck, label: "My Events", end: true },
  { to: "/company-portal/messages", icon: MessageCircle, label: "Messages" },
  { to: "/company-portal/support", icon: LifeBuoy, label: "Support" },
];

const VendorLayout = () => {
  const navigate = useNavigate();
  const { user, role, loading, signOut } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "true" && (role === "admin" || role === "super_admin");
  const previewVendorId = isPreview ? searchParams.get("vendorId") : null;
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileEmail, setProfileEmail] = useState<string | null>(null);
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgBrandColor, setOrgBrandColor] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    if (isPreview && previewVendorId) {
      supabase
        .from("vendors")
        .select("name, email, org_id")
        .eq("id", previewVendorId)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setProfileName((data as any).name || null);
            setProfileEmail((data as any).email || null);
            if ((data as any).org_id) {
              supabase
                .from("organizations")
                .select("logo_url, brand_color")
                .eq("id", (data as any).org_id)
                .maybeSingle()
                .then(({ data: org }) => {
                  if (org?.logo_url) setOrgLogoUrl(org.logo_url);
                  if ((org as any)?.brand_color) setOrgBrandColor((org as any).brand_color);
                });
            }
          }
        });
      return;
    }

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
    const fetchOrgLogo = async () => {
      const { data: vendor } = await supabase
        .from("vendors")
        .select("org_id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (vendor?.org_id) {
        const { data: org } = await supabase
          .from("organizations")
          .select("logo_url, brand_color")
          .eq("id", vendor.org_id)
          .maybeSingle();
        if (org?.logo_url) setOrgLogoUrl(org.logo_url);
        if ((org as any)?.brand_color) setOrgBrandColor((org as any).brand_color);
      }
    };
    fetchOrgLogo();
  }, [user, isPreview, previewVendorId]);

  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/auth" replace />;
  if (!isPreview) {
    if (role === "admin") return <Navigate to="/admin" replace />;
    if (role === "super_admin") return <Navigate to="/super-admin" replace />;
    if (role === "client") return <Navigate to="/portal" replace />;
  }

  const initials = (profileName || profileEmail || "?").charAt(0).toUpperCase();
  const previewQuery = isPreview ? `?preview=true&vendorId=${previewVendorId}` : "";

  return (
    <div className="min-h-screen bg-muted">
      {isPreview && (
        <div className="bg-accent text-accent-foreground px-4 py-2 text-center text-sm font-sans font-medium flex items-center justify-center gap-3">
          <span>Company Portal Preview Mode</span>
          <Link
            to="/admin"
            className="underline text-accent-foreground/80 hover:text-accent-foreground"
          >
            Back to Admin
          </Link>
        </div>
      )}

      <header className="relative bg-primary" style={orgBrandColor ? { backgroundColor: orgBrandColor } : undefined}>
        <div className="relative z-10 container mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between pt-6 pb-4">
            <img src={orgLogoUrl || logoFallback} alt="Logo" className="h-8 sm:h-10" />

            <div className="flex items-center gap-2">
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
                  {isPreview ? (
                    <DropdownMenuItem onClick={() => navigate("/admin")}>
                      <LogOut className="w-4 h-4 mr-2" /> Back to Admin
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={signOut}>
                      <LogOut className="w-4 h-4 mr-2" /> Sign Out
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <nav className="flex gap-1 pb-0 -mb-px">
            {navItems.map((item) => {
              const active = item.end
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={isPreview ? `${item.to}${previewQuery}` : item.to}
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

      <main className="container mx-auto px-4 sm:px-6 py-6 lg:py-8">
        <Outlet context={{ isPreview, previewVendorId }} />
      </main>
    </div>
  );
};

export default VendorLayout;
