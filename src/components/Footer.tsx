import { Link } from "react-router-dom";
import logoWhite from "@/assets/logo-white.png";

const Footer = () => {
  return (
    <footer className="bg-primary py-16">
      <div className="container mx-auto px-6">
        <div className="flex flex-col items-center text-center">
          <img
            src={logoWhite}
            alt="The Itinerary Assistant"
            className="h-20 w-auto mb-8"
          />
          <div className="flex gap-8 mb-8">
            <Link to="/" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-gold transition-colors">Home</Link>
            <Link to="/about" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-gold transition-colors">About</Link>
            <Link to="/services" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-gold transition-colors">Services</Link>
            <Link to="/contact" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-gold transition-colors">Contact</Link>
          </div>
          <div className="w-16 h-px bg-gold/20 mb-8" />
          <p className="text-gold-light/40 font-sans text-xs tracking-wider">
            © {new Date().getFullYear()} The Itinerary Assistant. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
