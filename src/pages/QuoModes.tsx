import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import SEO from "@/components/SEO";
import { ROUTES } from "@/lib/routes";
import {
  CalendarDays,
  Camera,
  Music,
  SquareStack,
  CreditCard,
  MessageSquare,
  Filter,
  FileText,
  Armchair,
  FolderOpen,
  ListChecks,
  ClipboardList,
  Monitor,
  Paintbrush,
  Cpu,
  ArrowRight,
} from "lucide-react";

/* ── Animation variants (match Features.tsx) ─── */
const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

/* ── Mode definitions ──────────────────────────── */
const modes = [
  {
    key: "planner",
    name: "PlannerQuo",
    tagline: "The Logistics Command Center",
    description:
      "Built for wedding and event planners who orchestrate every moving piece. PlannerQuo surfaces CAD floorplanning, seating charts, day-of timelines, and vendor coordination — so nothing slips through the cracks.",
    highlights: [
      { icon: Armchair, label: "CAD Floor Planning & Seating" },
      { icon: CalendarDays, label: "Day-of Timelines & Itineraries" },
      { icon: ListChecks, label: "Vendor Coordination Hub" },
    ],
    link: ROUTES.modePlanner,
    emoji: "🗓️",
  },
  {
    key: "photo",
    name: "PhotoQuo",
    tagline: "Your Gallery & Shot-List Studio",
    description:
      "Purpose-built for photographers who need seamless gallery delivery. PhotoQuo integrates Google Drive galleries, shot-list management, and sneak-peek sharing — all from one dashboard.",
    highlights: [
      { icon: FolderOpen, label: "Google Drive Galleries" },
      { icon: Camera, label: "Shot List Management" },
      { icon: Paintbrush, label: "Sneak Peek & Client Proofing" },
    ],
    link: ROUTES.modePhoto,
    emoji: "📸",
  },
  {
    key: "vibe",
    name: "VibeQuo",
    tagline: "Set the Mood, Own the Floor",
    description:
      "Designed for DJs and entertainers who need to nail every set. VibeQuo highlights music questionnaires, tech riders, and timeline-integrated set planning.",
    highlights: [
      { icon: Music, label: "Music Questionnaires" },
      { icon: ClipboardList, label: "Tech Riders & Gear Lists" },
      { icon: Monitor, label: "Set Planning & Cue Sheets" },
    ],
    link: ROUTES.featureTaskFlows,
    emoji: "🎧",
  },
  {
    key: "booth",
    name: "BoothQuo",
    tagline: "Design Approvals & Hardware Specs",
    description:
      "Tailored for photo-booth companies managing design proofs and hardware logistics. BoothQuo puts design approvals, equipment specs, and delivery checklists front and center.",
    highlights: [
      { icon: SquareStack, label: "Design Approvals & Proofing" },
      { icon: Cpu, label: "Hardware & Equipment Specs" },
      { icon: ListChecks, label: "Setup & Delivery Checklists" },
    ],
    link: ROUTES.featureEvents,
    emoji: "📷",
  },
] as const;

/* ── Core foundation features ──────────────────── */
const coreFeatures = [
  {
    icon: CreditCard,
    title: "0% Payment Markups",
    description: "Keep 100% of your contract fees. No hidden transaction surcharges.",
  },
  {
    icon: MessageSquare,
    title: "Unified Inbox",
    description: "Every SMS and email in one thread — never miss a client message.",
  },
  {
    icon: Filter,
    title: "Lead Pipeline",
    description: "Automated tracking from inquiry to signed contract.",
  },
  {
    icon: FileText,
    title: "Contract Engine",
    description: "Professional, legally-vetted agreement templates with e-signatures.",
  },
];

const QuoModes = () => {
  const [activeMode, setActiveMode] = useState(0);

  return (
    <>
      <SEO
        title="Quo Modes | Modular CRM for Wedding Professionals | EventQuo"
        description="Personalize your EventQuo experience with Quo Modes. Specialized tools for Planners, Photographers, DJs, and Photo Booth companies, all with 0% payment fees."
        path={ROUTES.modes}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          name: "Quo Modes – EventQuo",
          description:
            "Personalize your EventQuo experience with Quo Modes. Specialized tools for Planners, Photographers, DJs, and Photo Booth companies.",
          url: `https://eventquo.com${ROUTES.modes}`,
        }}
      />
      <Navbar />

      <main>
        {/* ── Hero ─────────────────────────────────── */}
        <section className="relative min-h-[50vh] flex items-center justify-center overflow-hidden bg-primary">
          <div className="relative z-10 container mx-auto px-6 text-center py-24 md:py-32">
            <motion.p
              className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6 }}
            >
              The EventQuo Philosophy
            </motion.p>
            <motion.h1
              className="text-4xl md:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight max-w-4xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
            >
              One Professional Engine.{" "}
              <span className="text-accent italic text-gray-500">Your Choice of Quo Modes.</span>
            </motion.h1>
            <motion.p
              className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.5 }}
            >
              EventQuo provides the <strong className="text-primary-foreground">Core</strong> that
              every pro needs — 0% fee payments, unified messaging, and ironclad contracts. You
              simply toggle the{" "}
              <strong className="text-primary-foreground">Quo Mode</strong> that matches your craft
              to reshape the UI.
            </motion.p>

            {/* ── Interactive Mode Switcher ─────── */}
            <motion.div
              className="mt-14 max-w-3xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.7 }}
            >
              {/* Toggle strip */}
              <div className="flex justify-center gap-2 md:gap-3 mb-6 flex-wrap">
                {modes.map((m, i) => (
                  <button
                    key={m.key}
                    onClick={() => setActiveMode(i)}
                    className={`px-4 py-2 rounded-sm text-xs font-sans font-semibold tracking-widest uppercase transition-all ${
                      activeMode === i
                        ? "bg-accent text-accent-foreground"
                        : "bg-primary-foreground/10 text-primary-foreground/60 hover:text-primary-foreground hover:bg-primary-foreground/15"
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>

              {/* Animated preview card */}
              <div className="rounded-sm border border-primary-foreground/10 bg-primary-foreground/5 overflow-hidden min-h-[200px] md:min-h-[240px]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={modes[activeMode].key}
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                    transition={{ duration: 0.3 }}
                    className="flex flex-col md:flex-row items-center gap-6 p-6 md:p-10"
                  >
                    <div className="flex-shrink-0 w-20 h-20 md:w-28 md:h-28 rounded-sm bg-accent/10 flex items-center justify-center text-4xl md:text-5xl">
                      {modes[activeMode].emoji}
                    </div>
                    <div className="text-left flex-1">
                      <p className="text-accent font-sans text-[10px] tracking-[0.25em] uppercase mb-1">
                        EventQuo Engine → {modes[activeMode].name}
                      </p>
                      <h3 className="text-xl md:text-2xl font-serif font-light text-primary-foreground mb-1">
                        {modes[activeMode].name}
                      </h3>
                      <p className="text-sm text-primary-foreground/60 font-sans mb-4">
                        {modes[activeMode].tagline}
                      </p>
                      <ul className="space-y-2">
                        {modes[activeMode].highlights.map((h) => (
                          <li
                            key={h.label}
                            className="flex items-center gap-2 text-sm font-sans text-primary-foreground/80"
                          >
                            <h.icon className="w-4 h-4 text-accent" />
                            {h.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── EventQuo Base (Core Features) ────── */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-5xl">
            <motion.div
              className="text-center mb-16"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Included in Every Quo Mode
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-3">
                The Elite Foundation
              </h2>
              <p className="text-muted-foreground font-sans max-w-xl mx-auto">
                Regardless of which mode you choose, you get the full EventQuo engine — powerful
                tools that never cost extra.
              </p>
            </motion.div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {coreFeatures.map((f, i) => (
                <motion.div
                  key={f.title}
                  className="bg-card border border-border rounded-sm p-8 text-center hover:shadow-lg hover:border-accent/50 transition-all"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
                >
                  <div className="w-12 h-12 rounded-sm bg-accent/10 flex items-center justify-center mx-auto mb-4">
                    <f.icon className="w-6 h-6 text-accent" />
                  </div>
                  <h3 className="font-serif text-base font-medium text-foreground mb-2">{f.title}</h3>
                  <p className="text-sm font-sans text-muted-foreground leading-relaxed">
                    {f.description}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Mode Selection Grid ──────────────── */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6 max-w-5xl">
            <motion.div
              className="text-center mb-16"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Choose Your Craft
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Four Modes. One Platform.
              </h2>
            </motion.div>
            <div className="grid sm:grid-cols-2 gap-8">
              {modes.map((m, i) => (
                <motion.div
                  key={m.key}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i + 1}
                  variants={fadeUp}
                >
                  <div className="group bg-card border border-border rounded-sm overflow-hidden hover:shadow-xl hover:border-accent/50 transition-all h-full flex flex-col">
                    <div className="p-8 flex-1">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="w-12 h-12 rounded-sm bg-accent/10 flex items-center justify-center text-2xl">
                          {m.emoji}
                        </div>
                        <div>
                          <h3 className="font-serif text-xl text-foreground">{m.name}</h3>
                          <p className="text-xs font-sans text-muted-foreground">{m.tagline}</p>
                        </div>
                      </div>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed mb-5">
                        {m.description}
                      </p>
                      <ul className="space-y-2 mb-6">
                        {m.highlights.map((h) => (
                          <li
                            key={h.label}
                            className="flex items-center gap-2 text-sm font-sans text-foreground"
                          >
                            <h.icon className="w-4 h-4 text-accent shrink-0" />
                            {h.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="px-8 pb-8">
                      <Link
                        to={m.link}
                        className="inline-flex items-center gap-1.5 text-accent font-sans text-sm font-medium tracking-wide group-hover:gap-2.5 transition-all"
                      >
                        Learn more <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ──────────────────────────────── */}
        <section className="py-24 bg-primary">
          <div className="container mx-auto px-6 text-center">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
                Ready to Find Your Flow?
              </h2>
              <p className="text-primary-foreground/70 font-sans mb-8 max-w-xl mx-auto">
                Create your free account and toggle the Quo Mode that fits your business — no
                credit card required.
              </p>
              <Link
                to="/auth?tab=signup"
                className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Get Started for Free
              </Link>
            </motion.div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default QuoModes;
