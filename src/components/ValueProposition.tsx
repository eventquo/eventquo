import { motion } from "framer-motion";
import { MapPin, Sparkles, Clock } from "lucide-react";

const pillars = [
  {
    icon: Sparkles,
    title: "Personally Planned",
    description:
      "No algorithms or AI — a real, dedicated travel planner crafts every detail of your Okanagan itinerary around your preferences and travel style.",
  },
  {
    icon: MapPin,
    title: "Locally Curated",
    description:
      "Our deep roots in the Okanagan Valley mean insider access to hidden gems, the best wineries, and local favorites tourists rarely find.",
  },
  {
    icon: Clock,
    title: "Easy Access to Everything",
    description:
      "Your personal client portal keeps your entire itinerary, updates, and trip details in one place — beautifully organized and always at your fingertips.",
  },
];

const ValueProposition = () => {
  return (
    <section className="py-24 md:py-32 bg-cream">
      <div className="container mx-auto px-6">
        <motion.div
          className="text-center max-w-2xl mx-auto mb-16"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4">
            Our Philosophy
          </p>
          <h2 className="text-3xl md:text-5xl font-serif font-light text-foreground leading-tight">
            A Real Person Planning Your Trip
          </h2>
          <div className="w-16 h-px bg-accent mx-auto mt-6" />
        </motion.div>

        <div className="grid md:grid-cols-3 gap-12 md:gap-8 max-w-5xl mx-auto">
          {pillars.map((pillar, i) => (
            <motion.div
              key={pillar.title}
              className="text-center"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: i * 0.15 }}
            >
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-full border border-accent/30 mb-6">
                <pillar.icon className="w-6 h-6 text-accent" />
              </div>
              <h3 className="text-xl font-serif font-medium text-foreground mb-3">
                {pillar.title}
              </h3>
              <p className="text-muted-foreground font-sans text-sm leading-relaxed">
                {pillar.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ValueProposition;
