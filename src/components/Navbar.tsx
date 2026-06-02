import { useState, useRef, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, LogOut, ChevronDown, LayoutDashboard, UserCog, Ticket } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ROUTES } from "@/lib/routes";
import { supabase } from "@/integrations/supabase/client";
import logoWhite from "@/assets/logo-eventquo-white.png";
import logoColor from "@/assets/logo-dark-long.png";

const featureLinks = [
  { to: ROUTES.featureAi, label: "AI Tools", isNew: true },
  { to: ROUTES.featureContacts, label: "Contact & Lead Management" },
  { to: ROUTES.featureVendors, label: "Vendor Management" },
  { to: ROUTES.featureEvents, label: "Event Budget Management" },
  { to: ROUTES.featureTaskFlows, label: "Task Flow Automation" },
  { to: ROUTES.featureGuestSeating, label: "Guest List & Floor Planner" },
  { to: ROUTES.featureEmailMarketing, label: "Email Marketing & Templates" },
  { to: ROUTES.featureAccounting, label: "Accounting & Reports" },
  { to: ROUTES.featureMobileApp, label: "Mobile App & PWA" },
];

const modeLinks = [
  { to: ROUTES.modes, label: "All Modes", sub: "Overview of Quo Modes" },
  { to: ROUTES.modes + "#planner", label: "PlannerQuo", sub: "The Logistics Command Center" },
  { to: ROUTES.modes + "#photo", label: "PhotoQuo", sub: "Your Gallery & Shot-List Studio" },
  { to: ROUTES.modes + "#vibe", label: "VibeQuo", sub: "Set the Mood, Own the Floor" },
  { to: ROUTES.modes + "#booth", label: "BoothQuo", sub: "Design Approvals & Hardware Specs" },
];

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [modesOpen, setModesOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileModesOpen, setMobileModesOpen] = useState(false);
  const [profile, setProfile] = useState<{ avatar_url: string | null; full_name: string | null }>({ avatar_url: null, full_name: null });
  const featuresRef = useRef<HTMLDivElement>(null);
  const modesRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const { user, role, signOut } = useAuth();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (featuresRef.current && !featuresRef.current.contains(e.target as Node)) {
        setFeaturesOpen(false);
      }
      if (modesRef.current && !modesRef.current.contains(e.target as Node)) {
        setModesOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile({ avatar_url: null, full_name: null });
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("avatar_url, full_name")
        .eq("id", user.id)
        .maybeSingle();
      if (cancelled) return;
      setProfile({
        avatar_url: (data as any)?.avatar_url ?? (user.user_metadata as any)?.avatar_url ?? null,
        full_name: (data as any)?.full_name ?? (user.user_metadata as any)?.full_name ?? null,
      });
    })();
    return () => { cancelled = true; };
  }, [user]);

  const links = [
    { to: "/", label: "Home" },
    { to: ROUTES.pricing, label: "Pricing" },
    { to: ROUTES.blog, label: "Blog" },
    { to: ROUTES.about, label: "About" },
    { to: ROUTES.contact, label: "Contact" },
  ];

  const isLoggedIn = !!user;

  const getDashboardLink = () => {
    if (role === "super_admin") return "/super-admin";
    if (role === "admin") return "/admin";
    if (role === "vendor") return "/vendor-portal";
    if (role === "client") return "/portal";
    return "/auth";
  };

  const getProfileLink = () => {
    if (role === "super_admin" || role === "admin") return "/admin/profile";
    if (role === "client") return "/portal";
    if (role === "vendor") return "/vendor-portal";
    return null;
  };

  const getTicketsLink = () => {
    if (role === "super_admin") return "/super-admin/tickets";
    if (role === "admin") return "/admin/support";
    if (role === "vendor") return "/vendor-portal/support";
    if (role === "client") return "/portal/support";
    if (role === "staff") return "/staff/support";
    if (role === "referrer") return "/referrer";
    return null;
  };

  const displayName = profile.full_name || user?.email || "Account";
  const roleLabel =
    role === "super_admin" ? "Super Admin" :
    role === "admin" ? "Admin" :
    role === "vendor" ? "Vendor" :
    role === "client" ? "Client" :
    role === "staff" ? "Staff" :
    role === "referrer" ? "Referrer" : "Member";

  const initials = (() => {
    const src = (profile.full_name || user?.email || "?").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return src.slice(0, 2).toUpperCase();
  })();

  const Avatar = ({ size = 32 }: { size?: number }) => (
    profile.avatar_url ? (
      <img
        src={profile.avatar_url}
        alt={displayName}
        className="rounded-full object-cover border border-border"
        style={{ width: size, height: size }}
      />
    ) : (
      <div
        className="rounded-full bg-accent/20 text-accent flex items-center justify-center font-sans font-semibold border border-accent/30"
        style={{ width: size, height: size, fontSize: size * 0.35 }}
      >
        {initials}
      </div>
    )
  );

  const isModesActive = location.pathname.startsWith("/modes") || location.pathname === ROUTES.modes;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-6">
        <Link to={role === "client" ? "/portal" : role === "vendor" ? "/vendor-portal" : "/"}>
          <img src={logoColor} alt="EventQuo" className="h-10 dark:hidden" />
          <img src={logoWhite} alt="EventQuo" className="h-10 hidden dark:block" />
        </Link>
        <div className="hidden md:flex items-center gap-8">
          {/* Home link */}
          <Link
            to="/"
            className={`text-sm font-sans font-medium tracking-widest uppercase transition-colors hover:text-accent ${
              location.pathname === "/" ? "text-accent text-slate-500" : "text-foreground"
            }`}
          >
            Home
          </Link>

          {/* Features dropdown */}
          <div ref={featuresRef} className="relative">
            <button
              onClick={() => { setFeaturesOpen(!featuresOpen); setModesOpen(false); }}
              className={`relative flex items-center gap-1 text-sm font-sans font-medium tracking-widest uppercase transition-colors hover:text-accent ${
                location.pathname.startsWith("/features") || location.pathname === ROUTES.features ? "text-accent text-slate-500" : "text-foreground"
              }`}
            >
              Features
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${featuresOpen ? "rotate-180" : ""}`} />
            </button>
            {featuresOpen && (
              <div className="absolute top-full left-0 mt-2 w-64 bg-background border border-border rounded-md shadow-lg py-2 z-50">
                <Link
                  to={ROUTES.features}
                  onClick={() => setFeaturesOpen(false)}
                  className={`block px-4 py-2.5 text-sm font-sans font-semibold hover:bg-muted transition-colors ${
                    location.pathname === ROUTES.features ? "text-accent text-slate-500" : "text-foreground"
                  }`}
                >
                  All Features
                </Link>
                <div className="border-t border-border my-1" />
                {featureLinks.map((fl) => (
                  <Link
                    key={fl.to}
                    to={fl.to}
                    onClick={() => setFeaturesOpen(false)}
                    className={`flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-sans font-medium hover:bg-muted transition-colors ${
                      location.pathname === fl.to ? "text-accent text-slate-500" : "text-foreground"
                    }`}
                  >
                    <span>{fl.label}</span>
                    {fl.isNew && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-destructive text-destructive-foreground shadow-sm">
                        New
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Modes dropdown */}
          <div ref={modesRef} className="relative">
            <button
              onClick={() => { setModesOpen(!modesOpen); setFeaturesOpen(false); }}
              className={`flex items-center gap-1 text-sm font-sans font-medium tracking-widest uppercase transition-colors hover:text-accent ${
                isModesActive ? "text-accent text-slate-500" : "text-foreground"
              }`}
            >
              Modes
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${modesOpen ? "rotate-180" : ""}`} />
            </button>
            {modesOpen && (
              <div className="absolute top-full left-0 mt-2 w-72 bg-background border border-border rounded-md shadow-lg py-2 z-50">
                {modeLinks.map((ml, i) => (
                  <Link
                    key={ml.to}
                    to={ml.to}
                    onClick={() => setModesOpen(false)}
                    className={`block px-4 py-2.5 hover:bg-muted transition-colors ${
                      i === 0 ? "border-b border-border mb-1 pb-3" : ""
                    }`}
                  >
                    <span className={`block text-sm font-sans ${i === 0 ? "font-semibold" : "font-medium"} ${
                      location.pathname === ml.to.split("#")[0] ? "text-accent text-slate-500" : "text-foreground"
                    }`}>
                      {ml.label}
                    </span>
                    <span className="block text-xs text-muted-foreground mt-0.5">{ml.sub}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Remaining links (Pricing, About, Contact) */}
          {links.slice(1).map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`text-sm font-sans font-medium tracking-widest uppercase transition-colors hover:text-accent ${
                location.pathname === link.to ? "text-accent text-slate-500" : "text-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}

          {isLoggedIn ? (
            <div ref={accountRef} className="relative">
              <button
                onClick={() => { setAccountOpen(!accountOpen); setFeaturesOpen(false); setModesOpen(false); }}
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full border border-border hover:border-accent transition-colors"
                aria-label="My account"
              >
                <Avatar size={30} />
                <span className="hidden lg:inline text-xs font-sans font-semibold tracking-wider uppercase text-foreground">
                  My Account
                </span>
                <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${accountOpen ? "rotate-180" : ""}`} />
              </button>
              {accountOpen && (
                <div className="absolute top-full right-0 mt-2 w-64 bg-background border border-border rounded-md shadow-lg py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-border">
                    <div className="text-sm font-sans font-semibold text-foreground truncate">{displayName}</div>
                    <div className="text-[11px] font-sans tracking-wider uppercase text-muted-foreground mt-0.5">{roleLabel}</div>
                  </div>
                  <Link
                    to={getDashboardLink()}
                    onClick={() => setAccountOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-sans font-medium text-foreground hover:bg-muted transition-colors"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    Go to Dashboard
                  </Link>
                  {getProfileLink() && (
                    <Link
                      to={getProfileLink()!}
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-sans font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <UserCog className="w-4 h-4" />
                      Profile Settings
                    </Link>
                  )}
                  {getTicketsLink() && (
                    <Link
                      to={getTicketsLink()!}
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-sans font-medium text-foreground hover:bg-muted transition-colors"
                    >
                      <Ticket className="w-4 h-4" />
                      My Tickets
                    </Link>
                  )}
                  <div className="border-t border-border my-1" />
                  <button
                    onClick={() => { setAccountOpen(false); signOut(); }}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-sans font-medium text-destructive hover:bg-destructive/10 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link
                to="/auth"
                className="text-sm font-sans font-medium tracking-widest uppercase text-foreground hover:text-accent transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/auth?tab=signup"
                className="ml-2 px-6 py-2.5 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Free Trial
              </Link>
            </>
          )}
        </div>
        <button
          onClick={() => setOpen(!open)}
          className="md:hidden text-foreground"
          aria-label="Toggle menu"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
      {open && (
        <div className="md:hidden bg-background border-t border-border px-6 py-4 space-y-4">
          <Link to="/" onClick={() => setOpen(false)} className="block text-sm font-sans font-medium tracking-widest uppercase text-foreground hover:text-accent transition-colors">Home</Link>

          {/* Mobile Features accordion */}
          <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground pt-1">Features</p>
          {featureLinks.map((fl) => (
            <Link
              key={fl.to}
              to={fl.to}
              onClick={() => setOpen(false)}
              className="block pl-3 text-sm font-sans font-medium text-foreground hover:text-accent transition-colors"
            >
              {fl.label}
            </Link>
          ))}

          {/* Mobile Modes accordion */}
          <button
            onClick={() => setMobileModesOpen(!mobileModesOpen)}
            className="flex items-center gap-1 text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground pt-1"
          >
            Modes
            <ChevronDown className={`w-3 h-3 transition-transform ${mobileModesOpen ? "rotate-180" : ""}`} />
          </button>
          {mobileModesOpen && modeLinks.map((ml) => (
            <Link
              key={ml.to}
              to={ml.to}
              onClick={() => setOpen(false)}
              className="block pl-3"
            >
              <span className="block text-sm font-sans font-medium text-foreground hover:text-accent transition-colors">
                {ml.label}
              </span>
              <span className="block text-xs text-muted-foreground">{ml.sub}</span>
            </Link>
          ))}

          {links.slice(1).map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setOpen(false)}
              className="block text-sm font-sans font-medium tracking-widest uppercase text-foreground hover:text-accent transition-colors"
            >
              {link.label}
            </Link>
          ))}
          {isLoggedIn ? (
            <div className="space-y-3 pt-3 border-t border-border">
              <div className="flex items-center gap-3 px-1">
                <Avatar size={40} />
                <div className="min-w-0">
                  <div className="text-sm font-sans font-semibold text-foreground truncate">{displayName}</div>
                  <div className="text-[11px] font-sans tracking-wider uppercase text-muted-foreground">{roleLabel}</div>
                </div>
              </div>
              <Link
                to={getDashboardLink()}
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 px-6 py-2.5 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
              >
                <LayoutDashboard className="w-4 h-4" />
                Go to Dashboard
              </Link>
              {getProfileLink() && (
                <Link
                  to={getProfileLink()!}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-center gap-2 px-6 py-2.5 border border-border text-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
                >
                  <UserCog className="w-4 h-4" />
                  Profile Settings
                </Link>
              )}
              {getTicketsLink() && (
                <Link
                  to={getTicketsLink()!}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-center gap-2 px-6 py-2.5 border border-border text-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
                >
                  <Ticket className="w-4 h-4" />
                  My Tickets
                </Link>
              )}
              <button
                onClick={() => { signOut(); setOpen(false); }}
                className="flex items-center justify-center gap-2 w-full px-6 py-2.5 bg-muted text-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <Link
              to="/auth?tab=signup"
              onClick={() => setOpen(false)}
              className="block text-center px-6 py-2.5 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
            >
              Start Free Trial
            </Link>
          )}
        </div>
      )}
    </nav>
  );
};

export default Navbar;
