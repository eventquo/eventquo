import SEO from "@/components/SEO";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Users, Calendar, BarChart3, FileText, CreditCard, Shield } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import screenshotDashboard from "@/assets/screenshot-admin-dashboard.png";
import screenshotClientPortal from "@/assets/screenshot-client-portal.png";
import screenshotAdminEvent from "@/assets/screenshot-admin-event.png";
import screenshotContacts from "@/assets/screenshot-contacts.png";
import screenshotEvents from "@/assets/screenshot-events.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.15 },
  }),
};

const features = [
  {
    icon: Users,
    title: "Contact Management",
    description:
      "Track leads, booked clients, and past customers in one place. Store contact details, notes, and communication history effortlessly.",
  },
  {
    icon: Calendar,
    title: "Event & Itinerary Builder",
    description:
      "Build detailed day-of timelines with time blocks, vendor assignments, and locations. Publish polished itineraries your clients can access anytime.",
  },
  {
    icon: BarChart3,
    title: "Vendor Directory",
    description:
      "Maintain your own curated vendor database with contact info, categories, costs, and communication logs — all tied to specific events.",
  },
  {
    icon: FileText,
    title: "Agreements & Forms",
    description:
      "Send digital contracts for e-signature and custom intake forms to collect guest details, preferences, and requirements before the big day.",
  },
  {
    icon: CreditCard,
    title: "Invoicing & Payments",
    description:
      "Create invoices, track payments, and charge management fees — all powered by Stripe. Your clients can pay directly from their portal.",
  },
  {
    icon: Shield,
    title: "Branded Client Portal",
    description:
      "Give your clients a beautiful, branded portal where they view their itinerary, sign agreements, complete forms, and communicate with you.",
  },
];

const About = () => {
  return (
    <>
      <SEO
        title="About EventQuo | CRM for Event & Wedding Planners"
        description="EventQuo is the all-in-one CRM built for event and wedding planners. Manage contacts, build itineraries, collect payments, and delight clients with a branded portal."
        path="/about-eventquo-event-planning-crm"
      />

      <Navbar />

      {/* Hero */}
      <section className="relative min-h-[55vh] flex items-center justify-center overflow-hidden bg-primary">
        <div className="relative z-10 container mx-auto px-6 text-center py-32">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
          >
            Built for Planners, by Planners
          </motion.p>
          <motion.h1
            className="text-4xl md:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight max-w-4xl mx-auto"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            The All-in-One CRM for{" "}
            <span className="text-accent italic text-gray-500">Event Planners</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.5 }}
          >
            Manage contacts, build stunning itineraries, collect payments, and give your clients a premium branded experience — all from one platform.
          </motion.p>
          <motion.div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to="/auth"
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Start Free Trial
            </Link>
            <Link
              to="/contact-eventquo"
              className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
            >
              Get in Touch
            </Link>
          </motion.div>
        </div>
      </section>

      <main>
        {/* Admin Dashboard Screenshot */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <motion.div
              className="text-center mb-14"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Your Command Center
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Everything You Need, One Dashboard
              </h2>
              <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
                Track revenue, monitor your contact pipeline, view upcoming events, and manage your entire business at a glance.
              </p>
            </motion.div>
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              <img
                src={screenshotDashboard}
                alt="EventQuo admin dashboard showing revenue, contacts, events, and pipeline overview"
                className="w-full h-auto"
                loading="lazy"
              />
            </motion.div>
          </div>
        </section>

        {/* Features Grid */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-16"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Powerful Features
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Everything a Planner Needs
              </h2>
            </motion.div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {features.map((feature, i) => (
                <motion.div
                  key={feature.title}
                  className="bg-background rounded-sm p-8 border border-border"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
                >
                  <div className="w-12 h-12 mb-5 rounded-full bg-accent/10 flex items-center justify-center">
                    <feature.icon className="w-5 h-5 text-accent" />
                  </div>
                  <h3 className="font-serif text-xl text-foreground mb-3">{feature.title}</h3>
                  <p className="font-sans text-sm text-muted-foreground leading-relaxed">
                    {feature.description}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Admin Event Detail Screenshot */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={0}
                variants={fadeUp}
              >
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                  Event Management
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  Build Beautiful Itineraries
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  Create detailed day-of timelines with time blocks, assign vendors, manage budgets, upload files, and send agreements — all from one event page.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Toggle events live so your clients see their polished itinerary in real-time on their branded portal.
                </p>
              </motion.div>
              <motion.div
                className="rounded-lg overflow-hidden shadow-2xl border border-border"
                initial={{ opacity: 0, x: 30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                <img
                  src={screenshotAdminEvent}
                  alt="EventQuo event detail page with itinerary builder, vendor management, and budget tracking"
                  className="w-full h-auto"
                  loading="lazy"
                />
              </motion.div>
            </div>
          </div>
        </section>

        {/* Events Module Screenshot */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div
                className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                <img
                  src={screenshotEvents}
                  alt="EventQuo events module with calendar view, event type filtering, and upcoming events list"
                  className="w-full h-auto"
                  loading="lazy"
                />
              </motion.div>
              <motion.div
                className="order-1 lg:order-2"
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={0}
                variants={fadeUp}
              >
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                  Event Calendar
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  See Your Schedule at a Glance
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  View all your events on a color-coded calendar with multi-month visibility. Filter by event type, search instantly, and block off unavailable dates.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Upcoming and recent events are listed below the calendar with status badges, contacts, and locations — so you always know what's next.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Client Portal Screenshot */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div
                className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                <img
                  src={screenshotClientPortal}
                  alt="EventQuo client portal showing a wedding event itinerary with vendor details and documents"
                  className="w-full h-auto"
                  loading="lazy"
                />
              </motion.div>
              <motion.div
                className="order-1 lg:order-2"
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={0}
                variants={fadeUp}
              >
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                  Client Experience
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  A Portal Your Clients Will Love
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  Your clients get their own branded portal where they can view their itinerary, see vendor contacts, download documents, sign agreements, and complete forms.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  No more back-and-forth emails. Everything they need is in one beautiful, easy-to-navigate place.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Contacts Screenshot */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={0}
                variants={fadeUp}
              >
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                  Contact Management
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  Your Contacts, Organized
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  Track every lead, booked client, and past customer in a powerful, filterable table. See contact details, source, type, and company at a glance.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Sort, group, and filter your pipeline — then take action with bulk emails, tags, and one-click portal invites.
                </p>
              </motion.div>
              <motion.div
                className="rounded-lg overflow-hidden shadow-2xl border border-border"
                initial={{ opacity: 0, x: 30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8 }}
              >
                <img
                  src={screenshotContacts}
                  alt="EventQuo contacts page showing a filterable table of leads and clients with type, email, phone, and source columns"
                  className="w-full h-auto"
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
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
                Ready to Streamline Your Planning Business?
              </h2>
              <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
                Join event and wedding planners who use EventQuo to save time, look professional, and delight their clients.
              </p>
              <Link
                to="/auth"
                className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Your Free Trial
              </Link>
            </motion.div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default About;
