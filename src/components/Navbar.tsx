import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { Menu, X, LogOut, ChevronDown, LayoutDashboard, UserCog } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import logoWhite from "@/assets/logo-eventquo-white.png";
import logoColor from "@/assets/logo-dark-long.png";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [profile, setProfile] = useState<{ avatar_url: string | null; full_name: string | null }>({ avatar_url: null, full_name: null });
  const accountRef = useRef<HTMLDivElement>(null);
  const { user, role, signOut } = useAuth();

  useEffect(() => {
    const handler = (e: MouseEvent) => {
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

  const isLoggedIn = !!user;

  const getDashboardLink = () => {
    if (role === "admin") return "/admin";
    if (role === "vendor") return "/company-portal";
    if (role === "client") return "/portal";
    if (role === "staff") return "/staff";
    if (role === "referrer") return "/referrer";
    return "/auth";
  };

  const getProfileLink = () => {
    if (role === "admin") return "/admin/profile";
    if (role === "client") return "/portal";
    if (role === "vendor") return "/company-portal";
    return null;
  };

  const displayName = profile.full_name || user?.email || "Account";
  const roleLabel =
    role === "admin" ? "Admin" :
    role === "vendor" ? "Company" :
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

  const homeLink = role === "client" ? "/portal" : role === "vendor" ? "/company-portal" : "/";

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-6">
        <Link to={homeLink}>
          <img src={logoColor} alt="EventQuo" className="h-10 dark:hidden" />
          <img src={logoWhite} alt="EventQuo" className="h-10 hidden dark:block" />
        </Link>
        <div className="hidden md:flex items-center gap-6">
          {isLoggedIn ? (
            <div ref={accountRef} className="relative">
              <button
                onClick={() => setAccountOpen(!accountOpen)}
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
          {isLoggedIn ? (
            <div className="space-y-3">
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
