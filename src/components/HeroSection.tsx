import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import logoWhite from "@/assets/logo-white.png";
import heroImage from "@/assets/hero-okanagan.jpg";

const HeroSection = () => {
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden">
      {/* Background image with dark overlay */}
      <div className="absolute inset-0">
        <img
          src={heroImage}
          alt="Beautiful Okanagan Valley landscape"
          className="w-full h-full object-cover"
          loading="eager"
        />
        <div className="absolute inset-0 bg-navy-dark/75" />
      </div>

      <div className="relative z-10 container mx-auto px-6 text-center">
        <motion.img
          src={logoWhite}
          alt="The Itinerary Assistant - Handcrafted Escapes"
          className="mx-auto h-32 md:h-44 w-auto mb-10"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        />
        <motion.h1
          className="text-4xl md:text-6xl lg:text-7xl font-serif font-light text-cream tracking-wide leading-tight max-w-4xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
        >
          A Real Planner for Your Ultimate{" "}
          <span className="text-gold italic">Okanagan</span> Vacation
        </motion.h1>
        <motion.p
          className="mt-6 text-gold-light/80 font-sans text-lg md:text-xl tracking-wide max-w-2xl mx-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.6 }}
        >
          Personally crafted by a local expert — not an algorithm. Your trip, planned by a human who knows the Okanagan inside out.
        </motion.p>
        <motion.div
          className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.9 }}
        >
          <Link
            to="/services"
            className="px-10 py-4 bg-gold text-navy-dark font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-gold-light transition-colors"
          >
            View Packages
          </Link>
          <Link
            to="/services"
            className="px-10 py-4 border border-gold/40 text-gold font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-gold/10 transition-colors"
          >
            Start Planning
          </Link>
        </motion.div>
      </div>

      {/* Scroll indicator */}
      <motion.div
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <div className="w-px h-12 bg-gradient-to-b from-gold/60 to-transparent" />
      </motion.div>
    </section>
  );
};

export default HeroSection;
