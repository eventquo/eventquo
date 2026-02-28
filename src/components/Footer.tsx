import { Link } from "react-router-dom";

const Footer = () => {
  return (
    <footer className="bg-primary py-16">
      <div className="container mx-auto px-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-8 h-8 rounded-sm bg-accent flex items-center justify-center">
              <span className="text-accent-foreground font-serif font-bold text-xs">IA</span>
            </div>
            <span className="text-xl font-serif font-semibold text-cream">Itinerary Assistant</span>
          </div>
          <div className="flex gap-8 mb-8">
            <Link to="/" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Home</Link>
            <Link to="/#pricing" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Pricing</Link>
            <Link to="/auth" className="text-gold-light/70 font-sans text-xs tracking-widest uppercase hover:text-accent transition-colors">Sign In</Link>
          </div>
          <div className="w-16 h-px bg-accent/20 mb-8" />
          <p className="text-gold-light/40 font-sans text-xs tracking-wider">
            © {new Date().getFullYear()} Itinerary Assistant. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
