import { Link } from "react-router-dom";
import logoWhite from "@/assets/logo-eventquo-white.png";

const Footer = () => {
  return (
    <footer className="bg-primary py-12">
      <div className="container mx-auto px-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-6">
            <img src={logoWhite} alt="EventQuo" className="h-8" />
          </div>
          <div className="flex flex-wrap justify-center gap-6 mb-6">
            <a href="https://eventquo.com" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Website</a>
            <Link to="/auth" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Sign In</Link>
            <Link to="/dashboard" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Dashboard</Link>
          </div>
          <div className="w-16 h-px bg-accent/20 mb-6" />
          <p className="text-gold-light/70 font-sans text-xs tracking-wider">
            © {new Date().getFullYear()} EventQuo. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
