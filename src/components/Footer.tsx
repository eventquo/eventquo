import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import logoWhite from "@/assets/logo-eventquo-white.png";

const Footer = () => {
  return (
    <footer className="bg-primary py-16">
      <div className="container mx-auto px-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-8">
            <img src={logoWhite} alt="EventQuo" className="h-10" />
          </div>
          <div className="flex flex-wrap justify-center gap-8 mb-8">
            <Link to="/" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Home</Link>
            <Link to={ROUTES.pricing} className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Pricing</Link>
            <Link to={ROUTES.about} className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">About</Link>
            <Link to={ROUTES.contact} className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Contact</Link>
            <Link to={ROUTES.blog} className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Blog</Link>
            <Link to={ROUTES.privacy} className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Privacy</Link>
            <Link to={ROUTES.conditions} className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Terms</Link>
            <Link to="/auth" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Sign In</Link>
          </div>
          <div className="w-16 h-px bg-accent/20 mb-8" />
          <p className="text-gold-light/40 font-sans text-xs tracking-wider">
            © {new Date().getFullYear()} EventQuo. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
