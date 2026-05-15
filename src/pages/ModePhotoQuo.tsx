import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import eventOverviewImg from "@/assets/photoquo-event-overview.png";
import sessionsImg from "@/assets/photoquo-sessions.png";
import shotListImg from "@/assets/photoquo-shot-list.png";
import sneakPeekImg from "@/assets/photoquo-sneak-peek.png";
import galleriesImg from "@/assets/photoquo-galleries.png";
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
  HardDrive,
  CreditCard,
  Camera,
  ListChecks,
  CalendarDays,
  Users,
  CheckCircle2,
  XCircle,
  MinusCircle,
  ArrowRight,
  Sparkles,
  Clock,
  ShieldCheck,
} from "lucide-react";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

/* ── Feature grid items ───────────────────────────── */
const features = [
  {
    icon: HardDrive,
    title: '"Bring Your Own Storage" (BYOS)',
    desc: "Connect your Google Drive or Dropbox — no monthly storage tiers, no per-gallery fees. Your storage, your rules. Unlimited galleries at zero extra cost.",
    img: galleriesImg,
  },
  {
    icon: CreditCard,
    title: "0% Payment Markup",
    desc: "Keep 100% of your session fees. EventQuo never takes a commission on contracts, retainers, or final payments. Only standard card-processing applies.",
    img: eventOverviewImg,
  },
  {
    icon: Camera,
    title: "Visual Storyboarding",
    desc: 'Plan every frame before the day arrives. The "Plan Photos" panel inside Day Planner lets you attach reference shots, notes, and timing to each itinerary block.',
    img: sneakPeekImg,
  },
  {
    icon: ListChecks,
    title: "Smart Shot Lists",
    desc: "Organize must-have shots by category. A built-in 20% \"High Priority\" cap keeps clients focused so your creative vision stays protected.",
    img: shotListImg,
  },
  {
    icon: CalendarDays,
    title: "Multi-Session Management",
    desc: "Engagements, bridal portraits, rehearsals, and the big day — all tracked under one Event ID with dedicated session cards, timelines, and contacts.",
    img: sessionsImg,
  },
  {
    icon: Users,
    title: "The Collaboration Loop",
    desc: "Attach vendors to sneak peeks and galleries. One-click email sends direct Drive links with professional branding, automating social credit sharing.",
    img: sneakPeekImg,
  },
];

/* ── Comparison table ─────────────────────────────── */
const comparisonRows = [
  {
    feature: "Gallery Storage",
    photo: "Unlimited (your Drive)",
    competitor: "Tiered plans (extra cost)",
    tave: "None (external only)",
  },
  {
    feature: "Platform Fees",
    photo: "0% commission",
    competitor: "% per transaction",
    tave: "Varies by plan",
  },
  {
    feature: "Day-of Planner",
    photo: "Visual timeline builder",
    competitor: "Not included",
    tave: "Basic text list",
  },
  {
    feature: "Vendor Networking",
    photo: "Automated credit sharing",
    competitor: "Manual only",
    tave: "Manual only",
  },
  {
    feature: "Shot List Builder",
    photo: "Built-in with priority cap",
    competitor: "Not included",
    tave: "Not included",
  },
  {
    feature: "Client Portal",
    photo: "Full portal + approvals",
    competitor: "Gallery-only view",
    tave: "Basic portal",
  },
];

/* ── Z-pattern sections ──────────────────────────── */
const zSections = [
  {
    label: "Shoot-to-Share Workflow",
    title: "From Shutter Click to Client Gallery — Seamlessly",
    text: "Upload once to your Google Drive and PhotoQuo handles the rest. Create multi-gallery albums (Engagement, Wedding, Sneak Peek), set cover photos, and let clients browse with a premium lightbox — all without leaving their portal. Bulk downloads, favouriting, and adjustable thumbnail sizes come standard.",
    img: sneakPeekImg,
  },
  {
    label: "The Client Portal Experience",
    title: "White-Glove Delivery Your Clients Will Rave About",
    text: "Clients see polished gallery cards — complete with cover photos, image counts, and creation dates. Inside, they get a full-screen viewer with zoom, favourites, and one-click downloads. No third-party branding, no confusion — just your work presented beautifully.",
    img: galleriesImg,
  },
];

/* ── FAQs ─────────────────────────────────────────── */
const faqs = [
  {
    q: "How do I switch from Pixieset or Shootproof?",
    a: "Simply connect your Google Drive, create your first gallery folder, and start uploading. There's no data migration needed — you keep your existing Drive structure. Your current contracts and clients can be imported via CSV in under five minutes.",
  },
  {
    q: "Is my data safe in Google Drive?",
    a: "Absolutely. Your files never leave Google's infrastructure. EventQuo uses OAuth2 with the drive.file scope — we can only access folders you explicitly share. Your credentials are encrypted at rest, and you can revoke access at any time from your Google Account settings.",
  },
  {
    q: "What if I need more than Google Drive?",
    a: "Dropbox integration is on the roadmap. In the meantime, Google Drive offers 15 GB free and affordable upgrade plans — far cheaper than paying per-gallery fees on legacy platforms.",
  },
  {
    q: "Can I use PhotoQuo for events other than weddings?",
    a: "Yes! PhotoQuo works for any event photography — corporate headshots, portraits, product launches, galas, and more. The session and gallery system adapts to any workflow.",
  },
  {
    q: "Do I need a separate subscription for galleries?",
    a: "No. Galleries are included in every EventQuo plan. Since photos live on your own Drive, there are no additional storage fees from us — ever.",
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
const ModePhotoQuo = () => {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "PhotoQuo by EventQuo",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description:
      "The ultimate Event Photographer CRM. Deliver high-end galleries via your own Google Drive. 0% payment fees, smart shot lists, and integrated visual timelines.",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  return (
    <>
      <SEO
        title="Wedding Photographer CRM & Event Gallery Hosting | PhotoQuo"
        description="The ultimate Event Photographer CRM. Deliver high-end galleries via your own Google Drive/Dropbox. 0% payment fees, smart shot lists, and integrated visual timelines."
        path={ROUTES.modePhoto}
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
                PhotoQuo Mode
              </motion.p>
              <motion.h1
                className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.15 }}
              >
                The Best CRM for Wedding Photographers{" "}
                <span className="text-accent italic text-gray-500 block sm:inline">
                  Who Hate "Storage Taxes."
                </span>
              </motion.h1>
              <motion.p
                className="mt-6 text-primary-foreground/70 font-sans text-base sm:text-lg tracking-wide max-w-2xl mx-auto"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.4 }}
              >
                Stop paying for separate gallery hosting. PhotoQuo is the only
                CRM that turns your existing Google Drive or Dropbox into a
                premium, branded client experience.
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
                  Get Started with PhotoQuo
                </Link>
                <Link
                  to={ROUTES.demo}
                  className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
                >
                  Book a Demo
                </Link>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ═══ Feature Grid ═══ */}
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
                The Pro Workflow
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Built Around How You Actually Shoot
              </h2>
            </motion.div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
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
                      <h3 className="font-serif text-lg text-foreground">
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
                PhotoQuo vs. The Field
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
                      PhotoQuo
                    </th>
                    <th className="text-left p-4 font-sans font-semibold text-muted-foreground">
                      Pixieset / Shootproof
                    </th>
                    <th className="text-left p-4 font-sans font-semibold text-muted-foreground">
                      Tave / HoneyBook
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row, i) => (
                    <tr
                      key={row.feature}
                      className={
                        i % 2 === 0 ? "bg-card" : "bg-muted/30"
                      }
                    >
                      <td className="p-4 font-sans font-medium text-foreground">
                        {row.feature}
                      </td>
                      <td className="p-4 font-sans text-foreground">
                        <CellIcon type="yes" />
                        {row.photo}
                      </td>
                      <td className="p-4 font-sans text-muted-foreground">
                        <CellIcon
                          type={
                            row.competitor.toLowerCase().includes("not")
                              ? "no"
                              : "partial"
                          }
                        />
                        {row.competitor}
                      </td>
                      <td className="p-4 font-sans text-muted-foreground">
                        <CellIcon
                          type={
                            row.tave.toLowerCase().includes("not") ||
                            row.tave.toLowerCase().includes("none")
                              ? "no"
                              : "partial"
                          }
                        />
                        {row.tave}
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
                {/* Visual placeholder */}
                <motion.div
                  className="flex-1 w-full"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={0}
                  variants={fadeUp}
                >
                  <div className="aspect-[16/10] rounded-lg border border-border overflow-hidden shadow-md">
                    <img src={s.img} alt={s.label} className="w-full h-full object-cover object-top" loading="lazy" />
                  </div>
                </motion.div>

                {/* Text */}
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

        {/* ═══ Trust / Security Bar ═══ */}
        <section className="py-12 bg-primary">
          <div className="container mx-auto px-6 max-w-4xl">
            <div className="flex flex-col md:flex-row items-center justify-center gap-8 text-primary-foreground/80 text-sm font-sans">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-accent" />
                <span>OAuth2 Encrypted Access</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-accent" />
                <span>Revoke Anytime</span>
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-accent" />
                <span>Files Never Leave Google</span>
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
                Ready to Switch?
              </p>
              <h2 className="text-3xl md:text-5xl font-serif font-light text-primary-foreground leading-tight mb-6">
                Ditch the Storage Tax.{" "}
                <span className="text-accent italic text-gray-500">Own Your Workflow.</span>
              </h2>
              <p className="text-primary-foreground/70 font-sans mb-10 max-w-xl mx-auto">
                Join photographers who keep 100% of their fees and deliver
                stunning galleries — all from one platform.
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

export default ModePhotoQuo;
