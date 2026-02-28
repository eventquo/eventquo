import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user } = useAuth();

  const links = [
    { to: "/", label: "Home" },
    { to: "/#pricing", label: "Pricing" },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-6">
        <Link to="/" className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-sm bg-accent flex items-center justify-center">
            <span className="text-accent-foreground font-serif font-bold text-xs">IA</span>
          </div>
          <span className="text-xl font-serif font-semibold text-foreground">Itinerary Assistant</span>
        </Link>
        <div className="hidden md:flex items-center gap-8">
          {links.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`text-sm font-sans font-medium tracking-widest uppercase transition-colors hover:text-accent ${
                location.pathname === link.to ? "text-accent" : "text-foreground"
              }`}
            >
              {link.label}
            </Link>
          ))}
          {user ? (
            <Link
              to="/dashboard"
              className="flex items-center gap-1.5 text-sm font-sans font-medium tracking-widest uppercase text-muted-foreground hover:text-accent transition-colors"
            >
              <User className="w-4 h-4" />
              Dashboard
            </Link>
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
          <Link
            to="/auth"
            onClick={() => setOpen(false)}
            className="block text-center px-6 py-2.5 bg-accent text-accent-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
          >
            {user ? "Dashboard" : "Start Free Trial"}
          </Link>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
