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
  LayoutDashboard,
  Armchair,
  FolderOpen,
  ListChecks,
  ClipboardList,
  Monitor,
  Paintbrush,
  Cpu,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/* ── Mode definitions ──────────────────────────────── */
const modes = [
  {
    key: "planner",
    name: "PlannerQuo",
    tagline: "The Logistics Command Center",
    description:
      "Built for wedding and event planners who orchestrate every moving piece. PlannerQuo surfaces CAD floorplanning, seating charts, day-of timelines, and vendor coordination—so nothing slips through the cracks.",
    highlights: [
      { icon: Armchair, label: "CAD Floor Planning & Seating" },
      { icon: CalendarDays, label: "Day-of Timelines & Itineraries" },
      { icon: ListChecks, label: "Vendor Coordination Hub" },
    ],
    gradient: "from-[hsl(var(--icon-sage))] to-[hsl(var(--icon-mint))]",
    accent: "hsl(var(--icon-sage))",
    link: ROUTES.featureGuestSeating,
    heroImage: "🗓️",
  },
  {
    key: "photo",
    name: "PhotoQuo",
    tagline: "Your Gallery & Shot-List Studio",
    description:
      "Purpose-built for photographers who need seamless gallery delivery. PhotoQuo integrates Google Drive galleries, shot-list management, and sneak-peek sharing—all from one dashboard.",
    highlights: [
      { icon: FolderOpen, label: "Google Drive Galleries" },
      { icon: Camera, label: "Shot List Management" },
      { icon: Paintbrush, label: "Sneak Peek & Client Proofing" },
    ],
    gradient: "from-[hsl(var(--icon-sky))] to-[hsl(var(--icon-lavender))]",
    accent: "hsl(var(--icon-sky))",
    link: ROUTES.featureEvents,
    heroImage: "📸",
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
    gradient: "from-[hsl(var(--icon-lavender))] to-[hsl(var(--icon-bpurple))]",
    accent: "hsl(var(--icon-lavender))",
    link: ROUTES.featureTaskFlows,
    heroImage: "🎧",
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
    gradient: "from-[hsl(var(--icon-rose))] to-[hsl(var(--icon-blush))]",
    accent: "hsl(var(--icon-rose))",
    link: ROUTES.featureEvents,
    heroImage: "📷",
  },
] as const;

/* ── Core foundation features ──────────────────────── */
const coreFeatures = [
  {
    icon: CreditCard,
    title: "0% Payment Markups",
    description: "Keep 100% of your contract fees. No hidden transaction surcharges.",
  },
  {
    icon: MessageSquare,
    title: "Unified Inbox",
    description: "Every SMS and email in one thread—never miss a client message.",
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
    <div className="min-h-screen bg-background text-foreground">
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

      {/* ── Hero Section ─────────────────────────────── */}
      <section className="pt-28 pb-16 md:pt-36 md:pb-24 px-6">
        <div className="container mx-auto max-w-5xl text-center">
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-muted-foreground mb-4"
          >
            The EventQuo Philosophy
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-3xl md:text-5xl font-serif font-bold leading-tight mb-6"
          >
            One Professional Engine.
            <br />
            <span className="text-accent-foreground/80">Your Choice of Quo Modes.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="max-w-2xl mx-auto text-base md:text-lg text-muted-foreground leading-relaxed"
          >
            EventQuo provides the <strong>Core</strong> that every pro needs—0% fee payments, unified messaging, and ironclad contracts. You simply toggle the <strong>Quo Mode</strong> that matches your craft to reshape the UI.
          </motion.p>

          {/* ── Interactive Mode Switcher ────────────── */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="mt-12 max-w-3xl mx-auto"
          >
            {/* Toggle strip */}
            <div className="flex justify-center gap-2 md:gap-3 mb-6 flex-wrap">
              {modes.map((m, i) => (
                <button
                  key={m.key}
                  onClick={() => setActiveMode(i)}
                  className={`relative px-4 py-2 rounded-full text-xs md:text-sm font-sans font-semibold tracking-wide uppercase transition-all ${
                    activeMode === i
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "bg-muted text-muted-foreground hover:bg-accent"
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>

            {/* Animated preview card */}
            <div className="relative rounded-xl border border-border bg-card overflow-hidden shadow-lg min-h-[220px] md:min-h-[260px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={modes[activeMode].key}
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{ duration: 0.3 }}
                  className="flex flex-col md:flex-row items-center gap-6 p-6 md:p-10"
                >
                  {/* Left – emoji + gradient glow */}
                  <div
                    className={`flex-shrink-0 w-24 h-24 md:w-32 md:h-32 rounded-2xl bg-gradient-to-br ${modes[activeMode].gradient} flex items-center justify-center text-5xl md:text-6xl shadow-inner`}
                  >
                    {modes[activeMode].heroImage}
                  </div>
                  {/* Right – details */}
                  <div className="text-left flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <LayoutDashboard className="w-4 h-4 text-muted-foreground" />
                      <span className="text-[10px] font-sans tracking-widest uppercase text-muted-foreground">
                        EventQuo Engine → {modes[activeMode].name}
                      </span>
                    </div>
                    <h3 className="text-xl md:text-2xl font-serif font-bold mb-1">
                      {modes[activeMode].name}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      {modes[activeMode].tagline}
                    </p>
                    <ul className="space-y-2">
                      {modes[activeMode].highlights.map((h) => (
                        <li key={h.label} className="flex items-center gap-2 text-sm">
                          <h.icon className="w-4 h-4 text-primary" />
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

      {/* ── EventQuo Base (Core Features) ──────────── */}
      <section className="py-16 md:py-24 bg-primary text-primary-foreground">
        <div className="container mx-auto max-w-5xl px-6">
          <p className="text-xs font-sans font-semibold tracking-[0.25em] uppercase opacity-60 mb-3 text-center">
            Included in Every Quo Mode
          </p>
          <h2 className="text-2xl md:text-4xl font-serif font-bold text-center mb-4">
            The Elite Foundation
          </h2>
          <p className="text-center text-sm md:text-base opacity-70 max-w-xl mx-auto mb-12">
            Regardless of which mode you choose, you get the full EventQuo engine—powerful tools that never cost extra.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {coreFeatures.map((f) => (
              <div
                key={f.title}
                className="rounded-xl border border-primary-foreground/10 bg-primary-foreground/5 p-6 text-center"
              >
                <f.icon className="w-8 h-8 mx-auto mb-3 opacity-80" />
                <h3 className="font-serif font-bold text-base mb-1">{f.title}</h3>
                <p className="text-xs opacity-70 leading-relaxed">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Mode Selection Grid ────────────────────── */}
      <section className="py-16 md:py-24 px-6">
        <div className="container mx-auto max-w-5xl">
          <p className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-muted-foreground mb-3 text-center">
            Choose Your Craft
          </p>
          <h2 className="text-2xl md:text-4xl font-serif font-bold text-center mb-12">
            Four Modes. One Platform.
          </h2>
          <div className="grid sm:grid-cols-2 gap-6">
            {modes.map((m) => (
              <Card
                key={m.key}
                className="group overflow-hidden hover:shadow-xl transition-shadow border-border"
              >
                {/* gradient accent bar */}
                <div className={`h-1.5 bg-gradient-to-r ${m.gradient}`} />
                <CardContent className="p-6">
                  <div className="flex items-center gap-3 mb-3">
                    <span className="text-3xl">{m.heroImage}</span>
                    <div>
                      <h3 className="text-lg font-serif font-bold">{m.name}</h3>
                      <p className="text-xs text-muted-foreground">{m.tagline}</p>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                    {m.description}
                  </p>
                  <ul className="space-y-1.5 mb-5">
                    {m.highlights.map((h) => (
                      <li key={h.label} className="flex items-center gap-2 text-sm">
                        <h.icon className="w-4 h-4 text-primary" />
                        {h.label}
                      </li>
                    ))}
                  </ul>
                  <Link to={m.link}>
                    <Button
                      variant="outline"
                      className="w-full group-hover:bg-primary group-hover:text-primary-foreground transition-colors"
                    >
                      Learn More
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ────────────────────────────────────── */}
      <section className="py-16 md:py-24 bg-accent/30 px-6 text-center">
        <div className="container mx-auto max-w-2xl">
          <h2 className="text-2xl md:text-4xl font-serif font-bold mb-4">
            Ready to Find Your Flow?
          </h2>
          <p className="text-muted-foreground text-sm md:text-base mb-8">
            Create your free account and toggle the Quo Mode that fits your business—no credit card required.
          </p>
          <Link to="/auth?tab=signup">
            <Button size="lg" className="px-10 text-sm tracking-widest uppercase">
              Get Started for Free
            </Button>
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default QuoModes;
