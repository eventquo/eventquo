import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import planningImage from "@/assets/app-screenshot-itinerary.png";

const FeaturedService = () => {
  return (
    <section className="py-24 md:py-32 bg-background">
      <div className="container mx-auto px-6">
        <div className="grid lg:grid-cols-2 gap-16 items-center max-w-6xl mx-auto">
          <motion.div
            className="relative"
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7 }}
          >
            <img
              src={planningImage}
              alt="Itinerary app screenshot showing a day-by-day travel plan"
              className="w-full rounded-sm shadow-2xl"
              loading="lazy"
            />
            <div className="absolute -bottom-4 -right-4 w-24 h-24 border-2 border-accent/30 rounded-sm" />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500">
              Our Signature Service
            </p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground leading-tight mb-6">
              Custom Itinerary — The Fastest Way to Plan Your Event
            </h2>
            <p className="text-muted-foreground font-sans leading-relaxed mb-4">
              Tell us your dates, interests, and travel style, and we'll deliver a
              beautifully crafted, day-by-day itinerary tailored just for you. From
              award-winning wineries and lakeside dining to hidden hiking trails and
              luxury accommodations — every moment is accounted for.
            </p>
            <p className="text-muted-foreground font-sans leading-relaxed mb-8">
              It's the easiest, most stress-free way to experience the Okanagan
              like a local — without the hours of research.
            </p>
            <Link
              to="/services"
              className="inline-flex items-center gap-3 px-8 py-3.5 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors group"
            >
              Explore Packages
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default FeaturedService;
