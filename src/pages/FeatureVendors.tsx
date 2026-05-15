import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Building2, MapPin, Tags, Ruler, DoorOpen,
  Mail, Shield, ClipboardList,
  Star, BarChart3, SlidersHorizontal,
} from "lucide-react";
import vendorsListImg from "@/assets/screenshot-vendors.png";
import vendorDetailImg from "@/assets/screenshot-vendor-detail.png";
import vendorEmailImg from "@/assets/screenshot-vendor-email.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const organizeFeatures = [
  { icon: Building2, title: "Service vs. Location Awareness", desc: "Distinguish between physical venues and mobile service providers to ensure your logistics are always accurate." },
  { icon: Tags, title: "Custom Categorization", desc: "Group partners by service type—such as Catering, AV, or Photography—to find exactly who you need in seconds." },
  { icon: MapPin, title: "Intelligent Data Fields", desc: "Store essential details like location coordinates for pinpoint navigation and mapping within your event plans." },
  { icon: DoorOpen, title: "Room & Capacity Tracking", desc: "For venues, manage specific room sizes and capacities that integrate directly with your seating and layout tools." },
];

const collabFeatures = [
  { icon: Mail, title: "Integrated Communication Logs", desc: "Every email and message sent through EventQuo is automatically archived within the vendor's profile for total transparency." },
  { icon: Shield, title: "Dedicated Vendor Portals", desc: "Grant your partners secure access to a portal where they can view their specific event assignments and updates." },
  { icon: ClipboardList, title: "Audit-Ready History", desc: "Track exactly when a vendor profile was updated and by which team member, maintaining accountability across your organization." },
];

const insightFeatures = [
  { icon: Star, title: "Performance Ratings", desc: "Maintain high-level averages of vendor performance to ensure you are always recommending the best talent to your clients." },
  { icon: BarChart3, title: "Category Analytics", desc: "Monitor the growth of your vendor network by category to identify where you need to expand your reach." },
  { icon: SlidersHorizontal, title: "Customizable Dashboards", desc: "Hide or show data points like \"Lead Source\" or \"Last Updated\" to create a view that matches your unique workflow." },
];

const FeatureVendors = () => (
  <>
    <SEO
      title="Vendor Management Module | EventQuo CRM for Event Planners"
      description="Organize, track, and collaborate with every partner in your ecosystem. EventQuo's Vendor Management Module turns your vendor list into a strategic asset."
      path="/features/vendor-management-for-events"
    />
    <Navbar />
    <main>
      {/* Hero */}
      <section className="relative min-h-[55vh] flex items-center justify-center overflow-hidden bg-primary">
        <div className="relative z-10 container mx-auto px-6 text-center py-28 md:py-36">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}
          >
            Feature Spotlight
          </motion.p>
          <motion.h1
            className="text-4xl md:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight max-w-4xl mx-auto"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}
          >
            Master Your Partners:{" "}
            <span className="text-accent italic text-gray-500">Vendor Management</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            Your central hub for organizing, tracking, and collaborating with every partner in your ecosystem — from local florists to global venues.
          </motion.p>
          <motion.div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to="/book-demo-event-planner-crm"
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
            <Link
              to="/features"
              className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
            >
              Explore All Features
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Intro */}
      <section className="py-16 md:py-20 bg-background">
        <div className="container mx-auto px-6 max-w-3xl text-center">
          <motion.p
            className="text-muted-foreground font-sans text-base md:text-lg leading-relaxed"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            Stop digging through spreadsheets and email threads. EventQuo provides a high-level, professional interface that turns your vendor list into a strategic asset.
          </motion.p>
        </div>
      </section>

      {/* Section 1 — Organize + Vendors List screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Smart Organization</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                A Smarter Way to Organize Your Network
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Our module goes beyond basic contact info, providing deep organizational tools tailored for the event industry.
              </p>
              <div className="space-y-6">
                {organizeFeatures.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="flex gap-4"
                    initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-full bg-accent/10 flex items-center justify-center">
                      <f.icon className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-foreground mb-1">{f.title}</h3>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border"
              initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={vendorsListImg} alt="EventQuo vendor list with service and location types, category badges, and quick search" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 2 — Collaboration + Email screenshot */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
              initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={vendorEmailImg} alt="EventQuo compose email dialog with rich text editor and template support" className="w-full h-auto" loading="lazy" />
            </motion.div>
            <motion.div
              className="order-1 lg:order-2"
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Team Collaboration</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Seamless Collaboration & Communication
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                EventQuo brings your vendors into the fold, ensuring everyone is working from the same playbook.
              </p>
              <div className="space-y-6">
                {collabFeatures.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="flex gap-4"
                    initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-full bg-accent/10 flex items-center justify-center">
                      <f.icon className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-foreground mb-1">{f.title}</h3>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 3 — Insights + Vendor Detail screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Data-Driven Decisions</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Insights to Drive Excellence
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Use data to refine your partnerships and improve your event outcomes.
              </p>
              <div className="space-y-6">
                {insightFeatures.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="flex gap-4"
                    initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-full bg-accent/10 flex items-center justify-center">
                      <f.icon className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-foreground mb-1">{f.title}</h3>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border"
              initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={vendorDetailImg} alt="EventQuo vendor detail page with portal access toggle, communications log, and stats sidebar" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Video — See It in Action */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-4xl text-center">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            See It in Action
          </motion.p>
          <motion.h2
            className="text-3xl md:text-4xl font-serif font-light text-foreground mb-10"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={1} variants={fadeUp}
          >
            Watch How It Works
          </motion.h2>
          <motion.div
            className="relative w-full rounded-lg overflow-hidden shadow-2xl border border-border"
            style={{ paddingBottom: "56.25%" }}
            initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
          >
            <iframe
              className="absolute inset-0 w-full h-full"
              src="https://www.youtube.com/embed/ar9j58u4jW8"
              title="EventQuo Vendor Management Demo"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary text-center">
        <div className="container mx-auto px-6">
          <motion.div
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Bring Order to Vendor Management?
            </h2>
            <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
              Join event planners who trust EventQuo to manage their entire partner ecosystem in one place.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/auth?tab=signup"
                className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Your Free Trial
              </Link>
              <Link
                to="/book-demo-event-planner-crm"
                className="inline-block px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
              >
                Book Your Demo
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </main>
    <Footer />
  </>
);

export default FeatureVendors;
