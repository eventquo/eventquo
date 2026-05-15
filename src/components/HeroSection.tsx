import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Rocket, ShieldCheck } from "lucide-react";
import { ROUTES } from "@/lib/routes";

const HeroSection = () => {
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-primary">
      {/* Subtle gradient background */}
      <div className="absolute inset-0 bg-gradient-to-br from-navy-dark via-primary to-navy-light" />
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-20 left-10 w-72 h-72 bg-accent rounded-full blur-3xl" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-accent rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 container mx-auto px-6 text-center">
        <motion.div
          className="inline-flex items-center gap-2 mb-6 px-4 py-1.5 border border-accent/30 rounded-full"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <Rocket className="w-3.5 h-3.5 text-accent" />
          <span className="text-xs font-sans font-semibold tracking-widest uppercase text-accent">
            Early-Stage Startup — Lock In Founder Pricing
          </span>
        </motion.div>

        <motion.h1
          className="text-4xl md:text-6xl lg:text-7xl font-serif font-light text-cream tracking-wide leading-tight max-w-4xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
        >
          The CRM Built for{" "}
          <span className="text-accent italic text-gray-500">Event Planners</span> &{" "}
          <span className="text-accent italic text-gray-500">Vendors</span>
        </motion.h1>
        <motion.p
          className="mt-6 text-gold-light/80 font-sans text-lg md:text-xl tracking-wide max-w-2xl mx-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
        >
          We're a young startup building the future of event planning software. Sign up today and your price is locked in forever — even as we grow and prices go up.
        </motion.p>

        <motion.div
          className="mt-6 inline-flex items-center gap-2 text-accent/90 font-sans text-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.65 }}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Founder pricing honored for life — guaranteed</span>
        </motion.div>

        <motion.div
          className="mt-8 flex flex-col sm:flex-row gap-4 justify-center"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.8 }}
        >
          <Link
            to={ROUTES.demo}
            className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-gold-dark transition-colors flex items-center justify-center gap-2"
          >
            Book Your Demo <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/auth?tab=signup"
            className="px-10 py-4 border border-accent/40 text-accent font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/10 transition-colors"
          >
            Start Free Trial
          </Link>
        </motion.div>
      </div>

      <motion.div
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <div className="w-px h-12 bg-gradient-to-b from-accent/60 to-transparent" />
      </motion.div>
    </section>
  );
};

export default HeroSection;
