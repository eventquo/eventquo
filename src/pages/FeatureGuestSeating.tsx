import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { motion } from "framer-motion";
import {
  Users, ClipboardList, Mail, BarChart3, Palette,
  LayoutGrid, Move, Save, Eye, Armchair,
  UserCheck, ListFilter, QrCode,
} from "lucide-react";
import guestListImg from "@/assets/feature-guest-list.png";
import rsvpImg from "@/assets/feature-rsvp-portal.png";
import floorPlannerImg from "@/assets/feature-floor-planner.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const guestFeatures = [
  { icon: ClipboardList, title: "Complete Guest Tracking", desc: "Track every invitee with status-colored avatars — Confirmed, Pending, and Declined — so you always know where your headcount stands." },
  { icon: ListFilter, title: "Custom Fields & Categories", desc: "Add event-specific fields like meal choice, table preference, or plus-one details. Categorize guests as VIP, Family, Friends, and more." },
  { icon: BarChart3, title: "Real-Time Dashboard", desc: "A live summary of total invited, confirmed, pending, and declined guests — updated the moment a response comes in." },
];

const rsvpFeatures = [
  { icon: Mail, title: "Email-Based Login", desc: "Guests access their RSVP through a simple email verification — no passwords, no accounts, just a clean one-click flow." },
  { icon: UserCheck, title: "One-Tap Responses", desc: "\"Yes, I'll be there!\" or \"Sorry, I can't make it\" — guests respond in a single tap with a beautifully branded interface." },
  { icon: QrCode, title: "Shareable Link", desc: "Copy your unique RSVP link and share it anywhere — emails, invitations, social media, or QR codes." },
];

const floorPlanFeatures = [
  { icon: LayoutGrid, title: "Drag-and-Drop Canvas", desc: "Place tables, chairs, stages, dance floors, bars, DJ booths, and more on an infinite canvas with snap-to-grid precision." },
  { icon: Palette, title: "Color-Coded Elements", desc: "Assign colors to tables and objects for quick visual organization. Chair colors reflect guest categories like VIP, Family, or Child." },
  { icon: Move, title: "Resize & Rotate", desc: "Adjust the size, rotation, and position of every element with pixel-level control. Build layouts that match your exact venue dimensions." },
];

const advancedFeatures = [
  { icon: Armchair, title: "Guest Seat Assignment", desc: "Drag confirmed guests directly onto chairs. The builder restricts assignments to confirmed RSVPs only to prevent errors." },
  { icon: Save, title: "Save to Venue", desc: "Save your layout as a venue template so you can reuse it across events — saving hours of setup for recurring locations." },
  { icon: Eye, title: "Capacity Inspector", desc: "A real-time progress bar compares total seats against confirmed guests, showing Open, Full, or Over status at a glance." },
];

const FeatureGuestSeating = () => (
  <>
    <SEO
      title="Guest List & Floor Planner | EventQuo CRM for Event Planners"
      description="Manage your guest lists, collect RSVPs, and design stunning floor plans with EventQuo's integrated Guest Management and Seating Planner tools."
      path="/features/guest-list-floor-planner-for-events"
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
            Guest Lists &{" "}
            <span className="text-accent italic text-gray-500">Floor Plans, Perfected</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            From the first RSVP to the last seat assignment — manage every guest and design every layout in one powerful, collaborative system.
          </motion.p>
          <motion.div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to={ROUTES.demo}
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
            <Link
              to="/auth?tab=signup"
              className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
            >
              Start Free Trial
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
            EventQuo's Guest Management and Floor Planner work together seamlessly — track RSVPs, organize categories, and assign seats on a beautiful drag-and-drop canvas, all shared with your clients in real time.
          </motion.p>
        </div>
      </section>

      {/* Section 1 — Guest List + Screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Guest Management</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Every Guest, Accounted For
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Build and manage your complete guest list with real-time status tracking, custom metadata, and a dashboard that updates the moment an RSVP arrives.
              </p>
              <div className="space-y-6">
                {guestFeatures.map((f, i) => (
                  <motion.div key={f.title} className="flex gap-4" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}>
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
              <img src={guestListImg} alt="EventQuo guest list showing status badges, categories, and RSVP tracking" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 2 — RSVP Portal + Screenshot */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1 max-w-md mx-auto"
              initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={rsvpImg} alt="EventQuo public RSVP portal with one-tap response buttons" className="w-full h-auto" loading="lazy" />
            </motion.div>
            <motion.div className="order-1 lg:order-2" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Public RSVP Portal</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Effortless RSVPs for Your Guests
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Share a branded public link where guests can confirm or decline their attendance in seconds — no logins, no friction, just beautiful simplicity.
              </p>
              <div className="space-y-6">
                {rsvpFeatures.map((f, i) => (
                  <motion.div key={f.title} className="flex gap-4" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}>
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

      {/* Section 3 — Floor Planner + Screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">CAD-Style Floor Planner</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Design Your Venue Layout
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                A professional-grade floor plan builder with snap-to-grid precision, venue templates, and a complete asset library — from round tables to photo booths.
              </p>
              <div className="space-y-6">
                {floorPlanFeatures.map((f, i) => (
                  <motion.div key={f.title} className="flex gap-4" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}>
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
              <img src={floorPlannerImg} alt="EventQuo floor plan builder with tables, chairs, stages, and guest seating assignments" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 4 — Advanced Features */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-4xl">
          <motion.div className="text-center mb-14" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Advanced Capabilities</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-4">
              More Than Just a Seating Chart
            </h2>
            <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
              From capacity tracking to venue template reuse, the Floor Planner is built for professionals who need precision and speed.
            </p>
          </motion.div>
          <div className="grid md:grid-cols-3 gap-8">
            {advancedFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                className="bg-card border border-border rounded-sm p-8"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
              >
                <div className="w-12 h-12 mb-5 rounded-full bg-accent/10 flex items-center justify-center">
                  <f.icon className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-serif text-xl text-foreground mb-3">{f.title}</h3>
                <p className="font-sans text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary text-center">
        <div className="container mx-auto px-6">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Perfect Your Guest Experience?
            </h2>
            <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
              Join event planners who save hours on guest management and floor planning with EventQuo.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/auth?tab=signup"
                className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Your Free Trial
              </Link>
              <Link
                to={ROUTES.demo}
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

export default FeatureGuestSeating;
