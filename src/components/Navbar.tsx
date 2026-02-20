import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import logoBlue from "@/assets/logo-blue.png";

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { user } = useAuth();

  const links = [
    { to: "/", label: "Home" },
    { to: "/about", label: "About" },
    { to: "/services", label: "Services" },
    { to: "/contact", label: "Contact" },
  ];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur-sm border-b border-border">
      <div className="container mx-auto flex items-center justify-between py-4 px-6">
        <Link to="/" className="flex items-center">
          <img src={logoBlue} alt="The Itinerary Assistant" className="h-12 w-auto" />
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
          <Link
            to="/services"
            className="ml-4 px-6 py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors"
          >
            Start Planning
          </Link>
          <Link
            to={user ? "/dashboard" : "/auth"}
            className="flex items-center gap-1.5 text-sm font-sans font-medium tracking-widest uppercase text-muted-foreground hover:text-accent transition-colors"
          >
            <User className="w-4 h-4" />
            {user ? (
              <span className="flex flex-col items-start leading-tight">
                <span>Dashboard</span>
                <span className="text-[10px] normal-case tracking-normal text-muted-foreground/70 truncate max-w-[160px]">{user.email}</span>
              </span>
            ) : "Sign In"}
          </Link>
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
            to="/services"
            onClick={() => setOpen(false)}
            className="block text-center px-6 py-2.5 bg-primary text-primary-foreground text-xs font-sans font-semibold tracking-widest uppercase rounded-sm"
          >
            Start Planning
          </Link>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
