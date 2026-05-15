import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { motion } from "framer-motion";
import { Users, Building2, CalendarDays, Workflow, ArrowRight, UsersRound, Mail, Receipt, Smartphone } from "lucide-react";
import contactsImg from "@/assets/feature-contacts-list.png";
import vendorsImg from "@/assets/screenshot-vendors.png";
import eventsImg from "@/assets/screenshot-events-calendar.png";
import flowsImg from "@/assets/screenshot-task-flows-list.png";
import guestSeatingImg from "@/assets/feature-floor-planner.png";
import emailTemplatesImg from "@/assets/feature-email-templates.png";
import accountingImg from "@/assets/feature-accounting-invoices.png";
import mobileAppImg from "@/assets/feature-mobile-dashboard.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const features = [
  {
    icon: Users,
    title: "Contact & Lead Management",
    desc: "A comprehensive relationship management system — from the first inquiry to the final invoice. Organize, communicate, and convert with one central hub.",
    img: contactsImg,
    to: ROUTES.featureContacts,
  },
  {
    icon: Building2,
    title: "Vendor Management",
    desc: "Your central hub for organizing, tracking, and collaborating with every partner in your ecosystem — from local florists to global venues.",
    img: vendorsImg,
    to: ROUTES.featureVendors,
  },
  {
    icon: CalendarDays,
    title: "Event Budget Management",
    desc: "Take the guesswork out of event finances. Manage client budgets and vendor costs in one synchronized, real-time view.",
    img: eventsImg,
    to: ROUTES.featureEvents,
  },
  {
    icon: Workflow,
    title: "Task Flow Automation",
    desc: "Automate follow-ups, emails, and workflows with intelligent triggers across contacts, payments, forms, and events.",
    img: flowsImg,
    to: ROUTES.featureTaskFlows,
  },
  {
    icon: UsersRound,
    title: "Guest List & Floor Planner",
    desc: "Manage guest RSVPs, assign seats, and design professional floor plans with a CAD-style drag-and-drop builder.",
    img: guestSeatingImg,
    to: ROUTES.featureGuestSeating,
  },
  {
    icon: Mail,
    title: "Email Marketing & Templates",
    desc: "Build branded email campaigns with a drag-and-drop builder, manage templates across Email, SMS, and Social DMs with token personalization.",
    img: emailTemplatesImg,
    to: ROUTES.featureEmailMarketing,
  },
  {
    icon: Receipt,
    title: "Accounting & Reports",
    desc: "Track invoices, manage expenses with category tagging, and generate P&L reports — all built into your event planning workflow.",
    img: accountingImg,
    to: ROUTES.featureAccounting,
  },
  {
    icon: Smartphone,
    title: "Mobile App & PWA",
    desc: "Install EventQuo on your phone — no app store needed. Full mobile experience with push notifications, offline access, and every feature at your fingertips.",
    img: mobileAppImg,
    to: ROUTES.featureMobileApp,
  },
];

const Features = () => (
  <>
    <SEO
      title="Features | EventQuo — CRM Built for Event Planners"
      description="Explore EventQuo's powerful feature set: Contact & Lead Management, Vendor Management, Event Budgets, and more. Everything you need to run your event business."
      path="/event-planning-crm-features"
    />
    <Navbar />
    <main>
      {/* Hero */}
      <section className="relative min-h-[50vh] flex items-center justify-center overflow-hidden bg-primary">
        <div className="relative z-10 container mx-auto px-6 text-center py-24 md:py-32">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}
          >
            Platform Overview
          </motion.p>
          <motion.h1
            className="text-4xl md:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight max-w-4xl mx-auto"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}
          >
            Everything You Need,{" "}
            <span className="text-accent italic text-gray-500">Nothing You Don't</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            EventQuo is an all-in-one CRM purpose-built for event planners. Explore the modules that power your entire workflow.
          </motion.p>
          <motion.div
            className="mt-10"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to={ROUTES.demo}
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Feature Cards */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Core Modules</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Built for Every Stage of Your Workflow
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((f, i) => (
              <motion.div
                key={f.to}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                custom={i + 1}
                variants={fadeUp}
              >
                <Link
                  to={f.to}
                  className="group block bg-card border border-border rounded-lg overflow-hidden shadow-sm hover:shadow-xl transition-shadow duration-300"
                >
                  <div className="aspect-[16/10] overflow-hidden">
                    <img
                      src={f.img}
                      alt={f.title}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                      loading="lazy"
                    />
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center">
                        <f.icon className="w-4 h-4 text-accent" />
                      </div>
                      <h3 className="font-serif text-xl text-foreground">{f.title}</h3>
                    </div>
                    <p className="text-sm font-sans text-muted-foreground leading-relaxed mb-4">{f.desc}</p>
                    <span className="inline-flex items-center gap-1.5 text-accent font-sans text-sm font-medium tracking-wide group-hover:gap-2.5 transition-all">
                      Learn more <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* More Coming Soon */}
      <section className="py-16 bg-muted">
        <div className="container mx-auto px-6 text-center">
          <motion.div
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Coming Soon</p>
            <h2 className="text-2xl md:text-3xl font-serif font-light text-foreground mb-3">
              More Modules on the Way
            </h2>
            <p className="text-muted-foreground font-sans max-w-xl mx-auto mb-8">
              We're constantly building new tools — from itinerary builders to client portals, workflow automation, and beyond.
            </p>
            <Link
              to={ROUTES.demo}
              className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
          </motion.div>
        </div>
      </section>
    </main>
    <Footer />
  </>
);

export default Features;
