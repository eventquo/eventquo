import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { ROUTES } from "@/lib/routes";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Armchair,
  CreditCard,
  CalendarDays,
  MessageSquare,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ArrowRight,
  Sparkles,
  Clock,
  ShieldCheck,
  FileText,
  Filter,
  Users,
  Workflow,
} from "lucide-react";
import floorPlanImg from "@/assets/feature-floor-planner.png";
import dayPlannerImg from "@/assets/screenshot-day-planner.png";
import inboxImg from "@/assets/screenshot-email-inbox.png";
import invoicesImg from "@/assets/screenshot-invoices.png";
import dashboardImg from "@/assets/screenshot-admin-dashboard.png";
import clientPortalImg from "@/assets/screenshot-client-portal.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

/* ── Power Features ──────────────────────────────── */
const features = [
  {
    icon: Armchair,
    title: "Native CAD Floorplanner",
    desc: "Build 2D layouts and seating charts directly inside the event — drag furniture, assign guests, measure distances, and export floor plans. No third-party apps required.",
    img: floorPlanImg,
  },
  {
    icon: CalendarDays,
    title: "Dynamic Itinerary Builder",
    desc: "Drag-and-drop timelines that sync to the client portal and export as polished PDFs for vendors. Attach vendor contacts, notes, and reference photos to every block.",
    img: dayPlannerImg,
  },
  {
    icon: MessageSquare,
    title: "Unified Communication",
    desc: 'Every email, SMS, and internal note with clients and vendors — logged in a single thread. One "Source of Truth" so nothing falls through the cracks.',
    img: inboxImg,
  },
  {
    icon: CreditCard,
    title: "0% Payment Markup",
    desc: "Keep 100% of your planning fees. EventQuo never takes a commission on contracts, retainers, or final invoices. Only standard card-processing applies.",
    img: invoicesImg,
  },
];

/* ── Comparison table ─────────────────────────────── */
const comparisonRows = [
  {
    feature: "2D/3D Floorplanning",
    planner: "Built-in CAD editor",
    aisle: "Not included",
    honey: "Not included",
  },
  {
    feature: "0% Payment Fees",
    planner: "Zero commission",
    aisle: "Varies by plan",
    honey: "2.5%+ per transaction",
  },
  {
    feature: "Dynamic Itineraries",
    planner: "Visual drag-and-drop",
    aisle: "Basic text list",
    honey: "Not included",
  },
  {
    feature: "Unified SMS / Email",
    planner: "Single threaded inbox",
    aisle: "Email only",
    honey: "Email only",
  },
  {
    feature: "Seating Chart Builder",
    planner: "Integrated with guest list",
    aisle: "Third-party required",
    honey: "Not included",
  },
  {
    feature: "Client Portal",
    planner: "Full portal + approvals",
    aisle: "Limited portal",
    honey: "Basic portal",
  },
];

/* ── Foundation features ──────────────────────────── */
const foundation = [
  {
    icon: FileText,
    title: "Professional Contract Templates",
    desc: "Legally-vetted agreement templates with dynamic token replacement and manual input fields for custom scopes.",
  },
  {
    icon: Filter,
    title: "Automated Lead Pipeline",
    desc: "Track every inquiry from first touchpoint to signed contract with visual pipeline stages and automated follow-ups.",
  },
  {
    icon: Workflow,
    title: "Client Onboarding Workflows",
    desc: "Trigger automated task flows, form sends, and welcome emails the moment an event moves to Booked.",
  },
  {
    icon: Users,
    title: "Multi-User Team Management",
    desc: "Invite team members, assign roles, and coordinate across planners with shared visibility into every event.",
  },
];

/* ── Z-pattern sections ──────────────────────────── */
const zSections = [
  {
    label: "Your Dashboard, Your Way",
    title: "A Bird's-Eye View of Every Moving Piece",
    text: "Customizable widgets surface what matters — upcoming events, overdue tasks, pipeline stats, and revenue at a glance. Drag, resize, and pin the cards that drive your workflow. Desktop or mobile, your command center travels with you.",
    img: dashboardImg,
  },
  {
    label: "The Client Experience",
    title: "A Portal That Makes You Look Like a Pro",
    text: "Clients access their own portal with event details, invoices, agreements, to-dos, and real-time updates. No back-and-forth emails — everything is organized, branded, and always up to date.",
    img: clientPortalImg,
  },
];

/* ── FAQs ─────────────────────────────────────────── */
const faqs = [
  {
    q: "How is PlannerQuo different from Aisle Planner?",
    a: "PlannerQuo includes a built-in CAD floorplanner, seating chart builder, and 0% payment fees — features that Aisle Planner either lacks or charges extra for. Plus, everything runs on the EventQuo Engine, giving you unified communication, automated workflows, and a full client portal out of the box.",
  },
  {
    q: "Can I switch from HoneyBook easily?",
    a: "Yes. Import your contacts via CSV, recreate your templates with our WYSIWYG editor, and connect Stripe for payments — all in under an hour. There's no lock-in and no data migration headaches.",
  },
  {
    q: "Do I need separate software for floor plans?",
    a: "No. PlannerQuo's CAD floorplanner is built right into the event view. Drag tables, chairs, stages, and structural assets onto a canvas, assign guests to seats, and share the plan with clients through the portal.",
  },
  {
    q: "Is PlannerQuo only for weddings?",
    a: "Not at all. PlannerQuo works for corporate events, galas, conferences, private parties, and any event that requires logistics coordination, vendor management, and client communication.",
  },
  {
    q: "What does 0% payment markup actually mean?",
    a: "EventQuo never adds a platform commission on top of your invoices. You pay only the standard Stripe processing fee (typically 2.9% + 30¢). The rest goes directly to you.",
  },
];

const CellIcon = ({ type }: { type: "yes" | "no" | "partial" }) => {
  if (type === "yes")
    return <CheckCircle2 className="w-4 h-4 text-emerald-500 inline mr-1.5" />;
  if (type === "no")
    return <XCircle className="w-4 h-4 text-destructive inline mr-1.5" />;
  return <MinusCircle className="w-4 h-4 text-muted-foreground inline mr-1.5" />;
};

/* ── Page Component ──────────────────────────────── */
const ModePlannerQuo = () => {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "PlannerQuo by EventQuo",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "The all-in-one Event Planner Software. Integrated CAD floorplans, 0% payment markups, and dynamic timelines. The professional alternative to Aisle Planner and Honeybook.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return (
    <>
      <SEO
        title="Best Wedding Planner CRM Software with Floorplans | PlannerQuo"
        description="The all-in-one Event Planner Software. Integrated CAD floorplans, 0% payment markups, and dynamic timelines. The professional alternative to Aisle Planner and Honeybook."
        path={ROUTES.modePlanner}
        jsonLd={jsonLd}
      />
      <Navbar />
      <main>
        {/* ═══ Hero ═══ */}
        <section className="relative min-h-[60vh] flex items-center justify-center overflow-hidden bg-primary">
          <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-[hsl(var(--navy-light))] opacity-80" />
          <div className="relative z-10 container mx-auto px-6 py-24 md:py-32 max-w-5xl">
            <div className="text-center">
              <motion.p
                className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6 }}
              >
                PlannerQuo Mode
              </motion.p>
              <motion.h1
                className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.15 }}
              >
                The Best Wedding Planner CRM{" "}
                <span className="text-accent italic text-gray-500 block sm:inline">
                  for High-Stakes Logistics.
                </span>
              </motion.h1>
              <motion.p
                className="mt-6 text-primary-foreground/70 font-sans text-base sm:text-lg tracking-wide max-w-2xl mx-auto"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.4 }}
              >
                Stop living in "Paperwork Purgatory." PlannerQuo is the only
                software that integrates CAD floorplanning, dynamic itineraries,
                and 0% fee payments into one seamless workspace.
              </motion.p>
              <motion.div
                className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.6 }}
              >
                <Link
                  to={ROUTES.beta}
                  className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
                >
                  Launch Your Command Center
                </Link>
                <Link
                  to={ROUTES.demo}
                  className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
                >
                  Watch a 60-Second Demo
                </Link>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ═══ Power Features Grid ═══ */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <motion.div
              className="text-center mb-16"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Power Features
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Your Entire Operation in One Place
              </h2>
            </motion.div>

            <div className="grid md:grid-cols-2 gap-8">
              {features.map((f, i) => (
                <motion.div
                  key={f.title}
                  className="group bg-card border border-border rounded-lg overflow-hidden shadow-sm hover:shadow-lg transition-shadow duration-300"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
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
                    <div className="flex items-center gap-3 mb-2">
                      <div className="w-9 h-9 rounded-full bg-accent/10 flex items-center justify-center">
                        <f.icon className="w-4 h-4 text-accent" />
                      </div>
                      <h3 className="font-serif text-xl text-foreground">
                        {f.title}
                      </h3>
                    </div>
                    <p className="text-sm font-sans text-muted-foreground leading-relaxed">
                      {f.desc}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ═══ Comparison Table ═══ */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6 max-w-5xl">
            <motion.div
              className="text-center mb-14"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                How We Stack Up
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                PlannerQuo vs. The Field
              </h2>
            </motion.div>

            <motion.div
              className="overflow-x-auto rounded-lg border border-border bg-card shadow-sm"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={1}
              variants={fadeUp}
            >
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left p-4 font-sans font-semibold text-foreground">
                      Feature
                    </th>
                    <th className="text-left p-4 font-sans font-semibold text-accent">
                      <Sparkles className="w-4 h-4 inline mr-1.5 -mt-0.5" />
                      PlannerQuo
                    </th>
                    <th className="text-left p-4 font-sans font-semibold text-muted-foreground">
                      Aisle Planner
                    </th>
                    <th className="text-left p-4 font-sans font-semibold text-muted-foreground">
                      HoneyBook
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row, i) => (
                    <tr
                      key={row.feature}
                      className={i % 2 === 0 ? "bg-card" : "bg-muted/30"}
                    >
                      <td className="p-4 font-sans font-medium text-foreground">
                        {row.feature}
                      </td>
                      <td className="p-4 font-sans text-foreground">
                        <CellIcon type="yes" />
                        {row.planner}
                      </td>
                      <td className="p-4 font-sans text-muted-foreground">
                        <CellIcon
                          type={
                            row.aisle.toLowerCase().includes("not")
                              ? "no"
                              : "partial"
                          }
                        />
                        {row.aisle}
                      </td>
                      <td className="p-4 font-sans text-muted-foreground">
                        <CellIcon
                          type={
                            row.honey.toLowerCase().includes("not")
                              ? "no"
                              : "partial"
                          }
                        />
                        {row.honey}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </motion.div>
          </div>
        </section>

        {/* ═══ Z-pattern Sections ═══ */}
        {zSections.map((s, idx) => (
          <section
            key={s.title}
            className={`py-20 md:py-28 ${idx % 2 === 0 ? "bg-background" : "bg-muted"}`}
          >
            <div className="container mx-auto px-6 max-w-5xl">
              <div
                className={`flex flex-col ${idx % 2 === 0 ? "md:flex-row" : "md:flex-row-reverse"} gap-12 items-center`}
              >
                <motion.div
                  className="flex-1 w-full"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={0}
                  variants={fadeUp}
                >
                  <div className="aspect-[16/10] rounded-lg border border-border overflow-hidden shadow-md">
                    <img
                      src={s.img}
                      alt={s.label}
                      className="w-full h-full object-cover object-top"
                      loading="lazy"
                    />
                  </div>
                </motion.div>

                <motion.div
                  className="flex-1 space-y-4"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={1}
                  variants={fadeUp}
                >
                  <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase text-gray-500">
                    {s.label}
                  </p>
                  <h2 className="text-2xl md:text-3xl font-serif font-light text-foreground leading-snug">
                    {s.title}
                  </h2>
                  <p className="text-muted-foreground font-sans leading-relaxed">
                    {s.text}
                  </p>
                </motion.div>
              </div>
            </div>
          </section>
        ))}

        {/* ═══ EventQuo Foundation ═══ */}
        <section className="py-20 md:py-28 bg-primary">
          <div className="container mx-auto px-6 max-w-5xl">
            <motion.div
              className="text-center mb-14"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                The EventQuo Engine
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground">
                Built on the Pro Foundation
              </h2>
              <p className="mt-4 text-primary-foreground/60 font-sans max-w-2xl mx-auto">
                Every PlannerQuo workspace runs on the EventQuo Engine — giving
                you the core tools that power every successful event business.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 gap-6">
              {foundation.map((f, i) => (
                <motion.div
                  key={f.title}
                  className="bg-primary-foreground/5 border border-primary-foreground/10 rounded-lg p-6"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
                >
                  <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center mb-4">
                    <f.icon className="w-5 h-5 text-accent" />
                  </div>
                  <h3 className="font-serif text-lg text-primary-foreground mb-2">
                    {f.title}
                  </h3>
                  <p className="text-sm font-sans text-primary-foreground/60 leading-relaxed">
                    {f.desc}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ═══ Trust Bar ═══ */}
        <section className="py-12 bg-muted">
          <div className="container mx-auto px-6 max-w-4xl">
            <div className="flex flex-col md:flex-row items-center justify-center gap-8 text-muted-foreground text-sm font-sans">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-accent" />
                <span>SOC 2 Compliant Infrastructure</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-accent" />
                <span>99.9% Uptime SLA</span>
              </div>
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-accent" />
                <span>PCI-DSS Secure Payments</span>
              </div>
            </div>
          </div>
        </section>

        {/* ═══ FAQ ═══ */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-3xl">
            <motion.div
              className="text-center mb-14"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Common Questions
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Frequently Asked Questions
              </h2>
            </motion.div>

            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={1}
              variants={fadeUp}
            >
              <Accordion type="single" collapsible className="space-y-2">
                {faqs.map((faq, i) => (
                  <AccordionItem
                    key={i}
                    value={`faq-${i}`}
                    className="border border-border rounded-lg px-4 bg-card"
                  >
                    <AccordionTrigger className="font-sans text-foreground text-left">
                      {faq.q}
                    </AccordionTrigger>
                    <AccordionContent className="font-sans text-muted-foreground leading-relaxed">
                      {faq.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </motion.div>
          </div>
        </section>

        {/* ═══ Bottom CTA ═══ */}
        <section className="py-20 md:py-28 bg-primary">
          <div className="container mx-auto px-6 text-center max-w-3xl">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500">
                Ready to Take Command?
              </p>
              <h2 className="text-3xl md:text-5xl font-serif font-light text-primary-foreground leading-tight mb-6">
                Ditch the Patchwork.{" "}
                <span className="text-accent italic text-gray-500">Own the Workflow.</span>
              </h2>
              <p className="text-primary-foreground/70 font-sans mb-10 max-w-xl mx-auto">
                Join planners who run flawless events with one integrated
                platform — from first inquiry to final walkthrough.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  to={ROUTES.beta}
                  className="inline-flex items-center gap-2 px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
                >
                  Get Started for Free
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to={ROUTES.modes}
                  className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
                >
                  Explore All Modes
                </Link>
              </div>
            </motion.div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default ModePlannerQuo;
