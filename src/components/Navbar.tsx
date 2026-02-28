import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, User, LogOut, CalendarCheck, Building2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import logoWhite from "@/assets/logo-white-transparent.png";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user, role, signOut } = useAuth();

  // Role-specific navigation links
  const getLinks = () => {
    if (role === "client") {
      return [
        { to: "/my-trips", label: "My Events", icon: CalendarCheck },
      ];
    }
    if (role === "vendor") {
      return [
        { to: "/vendor-portal", label: "My Events", icon: Building2 },
      ];
    }
    // Public / unauthenticated
    return [
      { to: "/", label: "Home" },
      { to: "/#pricing", label: "Pricing" },
    ];
  };

  const links = getLinks();
  const isLoggedIn = !!user;
  const displayEmail = user?.email;

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-6">
        <Link to={role === "client" ? "/my-trips" : role === "vendor" ? "/vendor-portal" : "/"}>
          <img src={logoWhite} alt="Itinerary Assistant" className="h-10 invert dark:invert-0" />
        </Link>
        <div className="hidden md:flex items-center gap-8">
          {links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`text-sm font-sans font-medium tracking-widest uppercase transition-colors hover:text-accent flex items-center gap-1.5 ${
                location.pathname === link.to ? "text-accent" : "text-foreground"
              }`}
            >
              {"icon" in link && link.icon && <link.icon className="w-4 h-4" />}
              {link.label}
            </Link>
          ))}

          {isLoggedIn ? (
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className="w-7 h-7 rounded-full bg-accent/20 flex items-center justify-center">
                  <User className="w-3.5 h-3.5 text-accent" />
                </div>
                <span className="font-sans text-xs tracking-wide max-w-[160px] truncate">
                  {displayEmail}
                </span>
              </div>
              <button
                onClick={signOut}
                className="flex items-center gap-1.5 text-sm font-sans font-medium tracking-widest uppercase text-muted-foreground hover:text-accent transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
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
                to="/auth"
                className="ml-2 px-6 py-2.5 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-gold-dark transition-colors"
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
          {links.map((link) => (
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
            <div className="space-y-3 pt-2 border-t border-border">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <User className="w-4 h-4 text-accent" />
                <span className="font-sans text-xs tracking-wide truncate">{displayEmail}</span>
              </div>
              <button
                onClick={() => { signOut(); setOpen(false); }}
                className="block w-full text-center px-6 py-2.5 bg-muted text-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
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
