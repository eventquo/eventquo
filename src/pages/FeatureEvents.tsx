import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  BarChart3, DollarSign, TrendingUp, ToggleLeft,
  Eye, FileText, Users, CreditCard, MessageSquare,
  CalendarDays, ClipboardList, Handshake,
} from "lucide-react";
import eventsCalendarImg from "@/assets/screenshot-events-calendar.png";
import eventDetailImg from "@/assets/screenshot-event-detail.jpg";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const trackingFeatures = [
  { icon: BarChart3, title: "Live Budget Progress Bar", desc: "Set the client's total budget and monitor spending via a visual progress bar that updates as you book." },
  { icon: DollarSign, title: "\"Budget Remaining\" Calculator", desc: "Instantly see exactly how much capital is left in the client's budget at any point in the planning process." },
  { icon: TrendingUp, title: "Automatic Vendor Syncing", desc: "When a vendor is added and their contract price is entered, the cost is automatically reflected in the event's total spend." },
];

const controlFeatures = [
  { icon: ToggleLeft, title: "Management Fee Toggles", desc: "Quickly toggle management or service fees on or off for individual line items to maintain accurate client reporting." },
  { icon: Eye, title: "Vendor Payment Snapshots", desc: "Get a high-level view of what has been paid versus what is still owed across all your event partners." },
  { icon: FileText, title: "Consolidated Financial View", desc: "View all agreements and financial documents in one place to ensure your budget aligns with signed contracts." },
];

const transparencyFeatures = [
  { icon: Users, title: "Self-Service Hub", desc: "Clients can view their financial standing, including invoices and upcoming payment schedules, at their convenience." },
  { icon: Handshake, title: "Integrated Agreements", desc: "Allow clients to review and manage their financial commitments and agreements alongside their event itinerary." },
  { icon: CreditCard, title: "Secure Payments", desc: "Clients can pay invoices and keep a card on file for seamless, automated billing — all from their portal." },
];

const FeatureEvents = () => (
  <>
    <SEO
      title="Event Budget Management | EventQuo CRM for Event Planners"
      description="Take the guesswork out of event finances. EventQuo's budgeting tool lets you manage client budgets and vendor costs in one synchronized view."
      path="/features/event-budget-management-software"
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
            Master the Numbers:{" "}
            <span className="text-accent italic text-gray-500">Event Budget Management</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            Take the guesswork out of event finances. Manage your client's expectations and your vendor costs in one synchronized view.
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
            Stop chasing spreadsheets and stay on top of your event's bottom line with high-level financial oversight built directly into every project.
          </motion.p>
        </div>
      </section>

      {/* Section 1 — Real-Time Financial Tracking + Events Calendar screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Financial Tracking</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Real-Time Financial Tracking
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Manage every dollar of your client's investment with tools designed for precision and transparency.
              </p>
              <div className="space-y-6">
                {trackingFeatures.map((f, i) => (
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
              <img src={eventsCalendarImg} alt="EventQuo events calendar with color-coded event types and upcoming events list" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 2 — Flexible Fee & Cost Controls + Event Detail screenshot */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
              initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={eventDetailImg} alt="EventQuo event detail page with budget tracker, vendor list, day planner, and management fees" className="w-full h-auto" loading="lazy" />
            </motion.div>
            <motion.div
              className="order-1 lg:order-2"
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Cost Controls</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Flexible Fee &amp; Cost Controls
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Tailor your billing and cost tracking to fit the unique needs of every project.
              </p>
              <div className="space-y-6">
                {controlFeatures.map((f, i) => (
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

      {/* Section 3 — Transparency for Clients */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-4xl">
          <motion.div
            className="text-center mb-14"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Client Transparency</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-4">
              Transparency for Your Clients
            </h2>
            <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
              Build trust by keeping your clients informed about their spending through their dedicated portal.
            </p>
          </motion.div>
          <div className="grid md:grid-cols-3 gap-8">
            {transparencyFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                className="bg-card border border-border rounded-sm p-8 text-center"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
              >
                <div className="w-12 h-12 mb-5 mx-auto rounded-full bg-accent/10 flex items-center justify-center">
                  <f.icon className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-serif text-xl text-foreground mb-3">{f.title}</h3>
                <p className="font-sans text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Videos — See It in Action */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-5xl text-center">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            See It in Action
          </motion.p>
          <motion.h2
            className="text-3xl md:text-4xl font-serif font-light text-foreground mb-12"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={1} variants={fadeUp}
          >
            Watch How It Works
          </motion.h2>
          <div className="grid md:grid-cols-2 gap-8">
            <motion.div
              className="relative w-full rounded-lg overflow-hidden shadow-2xl border border-border"
              style={{ paddingBottom: "56.25%" }}
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <iframe
                className="absolute inset-0 w-full h-full"
                src="https://www.youtube.com/embed/CXtGIubymHg"
                title="EventQuo Event Budget Overview"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </motion.div>
            <motion.div
              className="relative w-full rounded-lg overflow-hidden shadow-2xl border border-border"
              style={{ paddingBottom: "56.25%" }}
              initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.15 }}
            >
              <iframe
                className="absolute inset-0 w-full h-full"
                src="https://www.youtube.com/embed/9UhY7u9UIDw"
                title="EventQuo Event Management Demo"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary text-center">
        <div className="container mx-auto px-6">
          <motion.div
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Simplify Your Event Finances?
            </h2>
            <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
              Join event planners who trust EventQuo to keep every budget on track and every client informed.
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

export default FeatureEvents;
