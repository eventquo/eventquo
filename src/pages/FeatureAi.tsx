import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, Zap, Search, Users, Target, Workflow, FileSpreadsheet, ArrowRight } from "lucide-react";
import aiAssistantImg from "@/assets/ai-executive-assistant.png";
import aiContactSearchImg from "@/assets/ai-contact-search.png";
import aiFindSocialsImg from "@/assets/ai-find-socials.png";
import aiFindSocials2Img from "@/assets/ai-find-socials-2.png";
import aiSalesCoachImg from "@/assets/ai-sales-coach.png";
import aiFlowBuilderImg from "@/assets/ai-flow-builder.png";
import aiAccountingImg from "@/assets/ai-accounting-report.png";
import { ROUTES } from "@/lib/routes";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.08 },
  }),
};

interface AiFeature {
  icon: typeof Sparkles;
  eyebrow: string;
  heading: string;
  copy: string;
  benefit: string;
  img: string;
  alt: string;
  reverse?: boolean;
}

const aiFeatures: AiFeature[] = [
  {
    icon: Sparkles,
    eyebrow: "01 — AI Executive Assistant",
    heading: "Never Miss a Booking Again.",
    copy: "Log into your dashboard and get instantly briefed. Your AI Executive Assistant analyzes your pipeline, prioritizes your hottest leads, and tells you exactly who needs a follow-up today. It's like having a dedicated operations manager keeping your sales on track, 24/7.",
    benefit: "Total clarity on your daily revenue-generating tasks.",
    img: aiAssistantImg,
    alt: "EventQuo AI Executive Assistant dashboard widget showing pipeline insights",
  },
  {
    icon: Search,
    eyebrow: "02 — AI Contact Search",
    heading: "Find Your Perfect Clients in Seconds.",
    copy: "Stop manually scraping the web for leads. Just tell the AI what you're looking for — like \"wedding photographers in the Okanagan\" or \"corporate event planners in Vancouver\" — and it instantly pulls verified, highly-targeted contacts directly into your CRM.",
    benefit: "Turn hours of tedious lead generation into a single click.",
    img: aiContactSearchImg,
    alt: "EventQuo AI Contact Search dialog with natural language input",
    reverse: true,
  },
  {
    icon: Users,
    eyebrow: "03 — Find Socials",
    heading: "Instant Intel on Every Prospect.",
    copy: "Great sales are built on relationships. With one click, EventQuo scans the web and pulls your prospect's social media profiles directly into their contact card. See their latest work, understand their aesthetic, and build instant rapport before you even send the first email.",
    benefit: "Hyper-personalized outreach with zero research time.",
    img: aiFindSocialsImg,
    alt: "EventQuo Find Socials button on contact card with AI Lookup",
  },
  {
    icon: Target,
    eyebrow: "04 — AI Sales Coach",
    heading: "Master the Art of the Close.",
    copy: "Stuck on how to pitch a tricky prospect? Your AI Sales Coach lives right inside the contact record. It analyzes your previous interactions and the prospect's profile to give you real-time, actionable advice on exactly what to say to move the deal across the finish line.",
    benefit: "Higher conversion rates and confidence in every pitch.",
    img: aiSalesCoachImg,
    alt: "EventQuo AI Sales Coach generating personalized closing strategy",
    reverse: true,
  },
  {
    icon: Workflow,
    eyebrow: "05 — AI Flow Builder",
    heading: "Put Your Follow-Ups on Autopilot.",
    copy: "You don't need to be a developer to build powerful automations. Just describe what you want to happen in plain English — \"When a new inquiry comes in, send a welcome email and alert me on Slack\" — and the AI Flow Builder maps it out and sets it up for you.",
    benefit: "Scale your sales process without scaling your workload.",
    img: aiFlowBuilderImg,
    alt: "EventQuo AI Flow Builder with natural-language flow generation",
  },
  {
    icon: FileSpreadsheet,
    eyebrow: "06 — AI Accounting Report Creator",
    heading: "Turn Hours of Bookkeeping into Instant Insights.",
    copy: "Stop wrestling with spreadsheets and scattered invoices at the end of every month. Just ask the AI what you need to see — like \"generate a profit margin report for all summer weddings\" or \"show me outstanding balances for this quarter\" — and it instantly compiles your financial data into clear, actionable reports.",
    benefit: "Reclaim hours of tedious admin work and instantly identify your most profitable services so you know exactly where to focus your sales efforts.",
    img: aiAccountingImg,
    alt: "EventQuo Ask Quo AI for a custom accounting report dialog",
    reverse: true,
  },
];

const FeatureAi = () => (
  <>
    <SEO
      title="Sell More, Search Less: Meet the AI Inside EventQuo"
      description="EventQuo's built-in AI tools automate lead generation, analyze prospects, and coach you to close more bookings. Discover the AI Executive Assistant, AI Sales Coach, AI Flow Builder, and more."
      path="/features/ai-tools-for-event-planners"
    />
    <Navbar />
    <main>
      {/* Hero — uses brand primary + accent gradient overlay for premium AI feel */}
      <section className="relative min-h-[70vh] flex items-center justify-center overflow-hidden bg-primary">
        {/* Decorative AI gradient glow */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-[40rem] h-[40rem] rounded-full bg-accent/15 blur-[120px]" />
          <div className="absolute bottom-0 right-1/4 w-[36rem] h-[36rem] rounded-full bg-accent/10 blur-[120px]" />
        </div>

        <div className="relative z-10 container mx-auto px-6 text-center py-24 md:py-32">
          <motion.div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent/15 border border-accent/30 backdrop-blur-md mb-6"
            initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
          >
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            <span className="text-accent font-sans text-[11px] tracking-[0.25em] uppercase font-semibold">
              AI Inside EventQuo
            </span>
          </motion.div>

          <motion.h1
            className="text-4xl md:text-6xl lg:text-7xl font-serif font-light text-primary-foreground tracking-wide leading-[1.1] max-w-5xl mx-auto"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}
          >
            Your New Top-Performing Sales Team is{" "}
            <span className="text-accent italic text-gray-500">Built Right In.</span>
          </motion.h1>

          <motion.p
            className="mt-6 text-primary-foreground/75 font-sans text-base md:text-lg tracking-wide max-w-3xl mx-auto leading-relaxed"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            Stop wasting time doing manual research and guessing how to follow up. EventQuo's built-in AI tools automate your lead generation, analyze your prospects, and coach you to close more bookings — so you can focus on executing flawless events.
          </motion.p>

          <motion.div
            className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to="/auth?tab=signup"
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Start Your Free Trial
            </Link>
            <a
              href="#ai-features"
              className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
            >
              See the AI in Action
            </a>
          </motion.div>

          {/* Quos badge row */}
          <motion.div
            className="mt-12 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-primary-foreground/60 text-xs font-sans tracking-wider uppercase"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.9 }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-accent" /> Powered by Quos credits
            </span>
            <span className="hidden sm:inline w-1 h-1 rounded-full bg-primary-foreground/30" />
            <span>50 free Quos every month</span>
            <span className="hidden sm:inline w-1 h-1 rounded-full bg-primary-foreground/30" />
            <span>No setup required</span>
          </motion.div>
        </div>
      </section>

      {/* Feature breakdown */}
      <section id="ai-features" className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-20"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500">
              Six AI tools. One unfair advantage.
            </p>
            <h2 className="text-3xl md:text-5xl font-serif font-light text-foreground max-w-3xl mx-auto leading-tight">
              The AI Tools Closing Deals for Modern Event Pros
            </h2>
          </motion.div>

          <div className="space-y-24 md:space-y-32">
            {aiFeatures.map((f, idx) => (
              <motion.div
                key={f.heading}
                className={`grid md:grid-cols-2 gap-10 md:gap-16 items-center ${
                  f.reverse ? "md:[&>*:first-child]:order-2" : ""
                }`}
                custom={idx}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
              >
                {/* Copy */}
                <div>
                  <div className="inline-flex items-center gap-2 mb-5">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-gradient-to-br from-accent/20 to-accent/5 border border-accent/30">
                      <f.icon className="w-4 h-4 text-accent" />
                    </span>
                    <span className="text-accent font-sans text-[11px] tracking-[0.25em] uppercase font-semibold">
                      {f.eyebrow}
                    </span>
                  </div>
                  <h3 className="text-3xl md:text-4xl font-serif font-light text-foreground leading-tight mb-5">
                    {f.heading}
                  </h3>
                  <p className="text-muted-foreground font-sans text-base leading-relaxed mb-6">
                    {f.copy}
                  </p>
                  <div className="border-l-2 border-accent pl-4 py-1">
                    <p className="text-xs font-sans tracking-[0.2em] uppercase text-accent font-semibold mb-1">
                      The Benefit
                    </p>
                    <p className="text-foreground font-sans text-sm md:text-base">
                      {f.benefit}
                    </p>
                  </div>
                </div>

                {/* Screenshot */}
                <div className="relative">
                  {/* Glow background */}
                  <div className="absolute -inset-4 bg-gradient-to-br from-accent/20 via-transparent to-accent/10 blur-2xl opacity-60 pointer-events-none" />
                  <div className="relative rounded-md overflow-hidden border border-border bg-card shadow-xl">
                    <img
                      src={f.img}
                      alt={f.alt}
                      loading="lazy"
                      className="w-full h-auto block"
                    />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How Quos work — credit system */}
      <section className="py-20 bg-muted">
        <div className="container mx-auto px-6 max-w-4xl text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-accent/15 mb-6">
            <Zap className="w-6 h-6 text-accent" />
          </div>
          <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-4">
            Powered by <span className="italic text-accent text-gray-500">Quos</span> — your built-in AI credits.
          </h2>
          <p className="text-muted-foreground font-sans text-base max-w-2xl mx-auto mb-10">
            Every plan includes a monthly allowance of Quos to spend on AI. Most actions cost just 1 Quo. Need more? Top up anytime — no surprise bills, no monthly subscriptions to a separate AI provider.
          </p>
          <div className="grid sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
            {[
              { cost: "1 Quo", action: "Email Writer · Sales Coach · Find Socials · Executive Assistant · Flow Module" },
              { cost: "2 Quos", action: "AI Contact Search" },
              { cost: "5 Quos", action: "AI Accounting Report" },
            ].map((row) => (
              <div key={row.cost} className="bg-card border border-border rounded-sm p-5 text-left">
                <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-accent/10 text-accent text-xs font-sans font-bold tracking-wider mb-2">
                  <Zap className="w-3 h-3" /> {row.cost}
                </div>
                <p className="text-sm font-sans text-foreground/80 leading-relaxed">{row.action}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-24 bg-primary relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[50rem] h-[50rem] rounded-full bg-accent/10 blur-[140px]" />
        </div>
        <div className="relative z-10 container mx-auto px-6 text-center">
          <motion.h2
            className="text-3xl md:text-5xl font-serif font-light text-primary-foreground mb-4 leading-tight"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            Ready to let AI do the <span className="italic text-accent text-gray-500">heavy lifting</span>?
          </motion.h2>
          <p className="text-primary-foreground/70 font-sans text-base md:text-lg mb-10 max-w-2xl mx-auto">
            Join the event professionals who are closing more deals in less time with EventQuo.
          </p>
          <Link
            to="/auth?tab=signup"
            className="inline-flex items-center gap-2 px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
          >
            Start Your Free Trial <ArrowRight className="w-4 h-4" />
          </Link>
          <p className="mt-4 text-primary-foreground/50 font-sans text-xs">
            14-day free trial · No credit card required
          </p>
        </div>
      </section>
    </main>
    <Footer />
  </>
);

export default FeatureAi;
