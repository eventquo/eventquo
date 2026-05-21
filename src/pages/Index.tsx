import { useState } from "react";
import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarCheck, Users, CreditCard, BarChart3, Shield, Zap, CheckCircle2, Sparkles, Search, Target, Workflow, FileSpreadsheet, ArrowRight } from "lucide-react";
import { PLAN_TIERS } from "@/hooks/useAuth";
import { ROUTES } from "@/lib/routes";
import PartnersStrip from "@/components/PartnersStrip";

const features = [
  { icon: CalendarCheck, title: "Event Management", desc: "Create, organize, and track every detail of your events from start to finish." },
  { icon: Users, title: "Client Portal", desc: "Give your clients a branded portal to view their event details, files, and updates." },
  { icon: CreditCard, title: "Invoicing & Payments", desc: "Send invoices, track payments, and manage billing — all in one place." },
  { icon: BarChart3, title: "Dashboard Analytics", desc: "See your revenue, pipeline, and event status at a glance." },
  { icon: Shield, title: "Vendor Management", desc: "Keep your vendor contacts, communications, and files organized." },
  { icon: Zap, title: "Real-Time Chat", desc: "Communicate with clients directly through built-in messaging." },
];

const tierData = [
  {
    key: "package_one" as const,
    features: [
      "Up to 3 active projects",
      "1 team seat",
      "Client portal & to-do lists",
      "Booking links & payments",
      "Email sync (Gmail/IMAP)",
    ],
  },
  {
    key: "package_two" as const,
    popular: true,
    features: [
      "Unlimited active projects",
      "3 team seats",
      "CAD Seating Planner & Floorplans",
      "Vendor Portals & Ratings",
      "Omnichannel Inbox (SMS & Dialer)",
      "Design Approvals",
    ],
  },
  {
    key: "package_three" as const,
    features: [
      "Unlimited projects · 10 team seats",
      "Task Flow Automations",
      "Advanced Analytics in every module",
      "Custom branding & domain (white-label)",
      "Staff Portals & Scheduling",
      "Mass email outreach",
    ],
  },
];

const Index = () => {
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");

  return (
    <>
      <SEO
        title="EventQuo | The CRM Built for Event Planners & Vendors"
        description="EventQuo is the all-in-one CRM for event planners and vendors. Manage clients, events, vendors, invoicing, and more. Start your 14-day free trial today."
        path="/"
      />

      <Navbar />
      <main>
        <HeroSection />

        {/* Product walkthrough video — overlaps hero and next section */}
        <section className="relative z-20 -mt-32 md:-mt-48 mb-[-6rem] md:mb-[-8rem] pointer-events-none">
          <div className="container mx-auto px-6">
            <motion.div
              className="relative max-w-5xl mx-auto pointer-events-auto"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              {/* Glow */}
              <div className="absolute -inset-4 bg-gradient-to-br from-accent/30 via-accent/10 to-transparent blur-3xl rounded-3xl pointer-events-none" />

              {/* Browser-chrome frame */}
              <div className="relative rounded-xl overflow-hidden border border-accent/20 bg-[#0d0d1a] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]">
                {/* Top bar */}
                <div className="flex items-center gap-2 px-4 py-3 bg-[#1a1a2e] border-b border-white/5">
                  <span className="w-3 h-3 rounded-full bg-red-500/80" />
                  <span className="w-3 h-3 rounded-full bg-yellow-500/80" />
                  <span className="w-3 h-3 rounded-full bg-green-500/80" />
                  <div className="flex-1 flex justify-center">
                    <div className="px-4 py-1 rounded bg-white/5 text-white/50 text-xs font-sans tracking-wider">
                      app.eventquo.com
                    </div>
                  </div>
                </div>
                {/* Video */}
                <div className="relative aspect-video bg-black">
                  <iframe
                    className="absolute inset-0 w-full h-full"
                    src="https://www.youtube.com/embed/YQNcSJVrrls?rel=0&modestbranding=1"
                    title="EventQuo product walkthrough"
                    frameBorder={0}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* AI Spotlight — prominent showcase of the 6 AI tools */}
        <section className="relative py-24 md:py-28 pt-40 md:pt-56 overflow-hidden bg-primary">
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute top-0 left-1/4 w-[36rem] h-[36rem] rounded-full blur-[120px] opacity-40"
              style={{ background: "radial-gradient(circle, hsl(var(--vibrant-1) / 0.5), transparent 70%)" }}
            />
            <div
              className="absolute bottom-0 right-1/4 w-[32rem] h-[32rem] rounded-full blur-[120px] opacity-35"
              style={{ background: "radial-gradient(circle, hsl(var(--vibrant-2) / 0.45), transparent 70%)" }}
            />
          </div>

          <div className="relative z-10 container mx-auto px-6">
            <motion.div
              className="text-center mb-14 max-w-4xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border backdrop-blur-md mb-6"
                style={{
                  background: "linear-gradient(135deg, hsl(var(--vibrant-1) / 0.18), hsl(var(--vibrant-2) / 0.18))",
                  borderColor: "hsl(var(--vibrant-1) / 0.35)",
                }}
              >
                <Sparkles className="w-3.5 h-3.5 text-cream" />
                <span className="text-cream font-sans text-[11px] tracking-[0.25em] uppercase font-semibold">
                  AI Inside EventQuo
                </span>
              </div>
              <h2 className="text-3xl md:text-5xl font-serif font-light text-primary-foreground leading-tight tracking-wide">
                Your New Top-Performing Sales Team is{" "}
                <span
                  className="italic bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 60%, hsl(var(--vibrant-3)) 100%)",
                  }}
                >
                  Built Right In.
                </span>
              </h2>
              <p className="mt-5 text-primary-foreground/75 font-sans text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
                Six AI tools that automate lead generation, analyze prospects, and coach you to close more bookings — without leaving your CRM.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-6xl mx-auto">
              {[
                { icon: Sparkles, title: "AI Executive Assistant", desc: "Daily pipeline brief — exactly who needs follow-up today." },
                { icon: Search, title: "AI Contact Search", desc: "Describe your ideal client and pull verified contacts in seconds." },
                { icon: Users, title: "Find Socials", desc: "One-click social profile lookup for hyper-personalized outreach." },
                { icon: Target, title: "AI Sales Coach", desc: "Real-time advice on exactly what to say to close the deal." },
                { icon: Workflow, title: "AI Flow Builder", desc: "Describe an automation in plain English — AI builds it for you." },
                { icon: FileSpreadsheet, title: "AI Accounting Reports", desc: "Ask the AI for any custom financial report. Get PDF or CSV instantly." },
              ].map((t, i) => (
                <motion.div
                  key={t.title}
                  className="group relative bg-primary-foreground/5 border border-primary-foreground/10 rounded-md p-6 backdrop-blur-md hover:border-accent/40 hover:bg-primary-foreground/[0.07] transition-all"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06 }}
                >
                  <div
                    className="w-10 h-10 rounded-md flex items-center justify-center mb-4 text-white shadow-lg"
                    style={{
                      background: "linear-gradient(135deg, hsl(var(--vibrant-1)), hsl(var(--vibrant-2)))",
                      boxShadow: "0 8px 24px -8px hsl(var(--vibrant-1) / 0.5)",
                    }}
                  >
                    <t.icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-serif font-medium text-primary-foreground mb-1.5">{t.title}</h3>
                  <p className="text-primary-foreground/65 font-sans text-sm leading-relaxed">{t.desc}</p>
                </motion.div>
              ))}
            </div>

            <motion.div
              className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
            >
              <Link
                to={ROUTES.featureAi}
                className="inline-flex items-center gap-2 px-8 py-3.5 text-action-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-md shadow-lg shadow-[hsl(var(--vibrant-1)/0.4)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.5)] hover:-translate-y-0.5 transition-all"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--action)) 50%, hsl(var(--vibrant-2)) 100%)",
                }}
              >
                Explore All AI Tools <ArrowRight className="w-4 h-4" />
              </Link>
              <span className="inline-flex items-center gap-1.5 text-primary-foreground/60 text-xs font-sans tracking-wider uppercase">
                <Zap className="w-3.5 h-3.5 text-accent" /> 50 free Quos every month
              </span>
            </motion.div>
          </div>
        </section>

        {/* Features */}
        <section className="py-24 bg-background">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-16"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h2 className="text-3xl md:text-4xl font-serif font-medium text-foreground mb-4">
                Everything You Need to{" "}
                <span
                  className="italic bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 60%, hsl(var(--vibrant-3)) 100%)",
                  }}
                >
                  Run Your Business
                </span>
              </h2>
              <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
                A complete platform purpose-built for event planners and vendors — from first inquiry to final invoice.
              </p>
            </motion.div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
              {features.map((f, i) => (
                <motion.div
                  key={f.title}
                  className="bg-card border border-border rounded-sm p-8 hover:shadow-lg hover:border-accent/50 transition-all"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                >
                  <div
                    className="w-12 h-12 rounded-md flex items-center justify-center mb-4 text-white shadow-md"
                    style={{
                      background: "linear-gradient(135deg, hsl(var(--vibrant-1)), hsl(var(--vibrant-2)))",
                      boxShadow: "0 8px 20px -8px hsl(var(--vibrant-1) / 0.45)",
                    }}
                  >
                    <f.icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-serif font-medium text-foreground mb-2">{f.title}</h3>
                  <p className="text-muted-foreground font-sans text-sm">{f.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Featured Partners */}
        <PartnersStrip />

        {/* Social proof */}
        <section className="py-16 bg-muted">
          <div className="container mx-auto px-6 text-center">
            <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-6">
              Trusted by Event Planners Everywhere
            </p>
            <div className="flex flex-wrap justify-center gap-12 items-center opacity-60">
              <span className="text-2xl font-serif text-foreground">Weddings & Co</span>
              <span className="text-2xl font-serif text-foreground">Summit Events</span>
              <span className="text-2xl font-serif text-foreground">Bloom Studio</span>
              <span className="text-2xl font-serif text-foreground">Elevate Planning</span>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-24 bg-background">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-8"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-sans font-bold tracking-widest uppercase mb-4 border"
                style={{
                  background: "linear-gradient(135deg, hsl(var(--vibrant-1) / 0.12), hsl(var(--vibrant-2) / 0.12))",
                  borderColor: "hsl(var(--vibrant-1) / 0.3)",
                  color: "hsl(var(--vibrant-1))",
                }}
              >
                Simple, Transparent Pricing
              </span>
              <h2 className="text-3xl md:text-4xl font-serif font-medium text-foreground mb-4">
                Plans That{" "}
                <span
                  className="italic bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 60%, hsl(var(--vibrant-3)) 100%)",
                  }}
                >
                  Scale With You
                </span>
              </h2>
              <p className="text-muted-foreground font-sans">
                Choose the plan that fits your business. Upgrade, downgrade, or cancel anytime.
              </p>
            </motion.div>

            {/* Billing toggle */}
            <div className="flex justify-center mb-10">
              <div className="flex items-center gap-2 bg-muted rounded-full p-1">
                <button
                  onClick={() => setBillingInterval("monthly")}
                  className={`px-5 py-2 text-xs font-sans font-semibold tracking-wider uppercase rounded-full transition-colors ${
                    billingInterval === "monthly"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Monthly
                </button>
                <button
                  onClick={() => setBillingInterval("yearly")}
                  className={`px-5 py-2 text-xs font-sans font-semibold tracking-wider uppercase rounded-full transition-colors relative ${
                    billingInterval === "yearly"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Yearly
                  <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-accent text-accent-foreground">
                    2 months free
                  </span>
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {tierData.map((td, i) => {
                const plan = PLAN_TIERS[td.key];
                const monthlyPrice = plan.price;
                const yearlyPrice = plan.yearly_price;
                const displayPrice = billingInterval === "yearly" ? yearlyPrice : monthlyPrice;
                const perMonthYearly = yearlyPrice / 12;

                return (
                  <motion.div
                    key={td.key}
                    className={`relative bg-card border rounded-sm p-8 flex flex-col ${
                      td.popular ? "border-accent shadow-lg scale-105" : "border-border"
                    }`}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                  >
                    {td.popular && (
                      <span
                        className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 text-white text-xs font-sans font-bold tracking-widest uppercase rounded-full whitespace-nowrap shadow-md"
                        style={{
                          background: "linear-gradient(135deg, hsl(var(--vibrant-1)), hsl(var(--vibrant-2)))",
                        }}
                      >
                        Most Popular
                      </span>
                    )}
                    <h3 className="text-xl font-serif font-medium text-foreground">{plan.name}</h3>
                    <div className="mt-4 mb-1">
                      <span className="text-4xl font-serif font-semibold text-foreground">${displayPrice.toFixed(2)}</span>
                      <span className="text-muted-foreground font-sans text-sm">/{billingInterval === "yearly" ? "yr" : "mo"}</span>
                    </div>
                    {billingInterval === "yearly" ? (
                      <div className="mb-6">
                        <span className="text-xs font-sans text-muted-foreground">
                          ${perMonthYearly.toFixed(2)}/mo · <span className="text-accent font-semibold line-through decoration-muted-foreground/50">${(monthlyPrice * 12).toFixed(2)}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="mb-6" />
                    )}
                    <ul className="space-y-3 mb-8 flex-1">
                      {td.features.map((f) => (
                        <li key={f} className="flex items-center gap-2 text-sm font-sans text-foreground">
                          <CheckCircle2 className="w-4 h-4 text-accent shrink-0" /> {f}
                        </li>
                      ))}
                    </ul>
                    <Link
                      to="/auth?tab=signup"
                      className={`block text-center py-3 font-sans font-semibold text-xs tracking-widest uppercase rounded-md transition-all ${
                        td.popular
                          ? "text-action-foreground shadow-lg shadow-[hsl(var(--vibrant-1)/0.4)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.5)] hover:-translate-y-0.5"
                          : "bg-primary text-primary-foreground hover:bg-navy-light"
                      }`}
                      style={
                        td.popular
                          ? {
                              background:
                                "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--action)) 50%, hsl(var(--vibrant-2)) 100%)",
                            }
                          : undefined
                      }
                    >
                      Start Free Trial
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="relative py-24 bg-primary overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div
              className="absolute top-0 left-1/3 w-[36rem] h-[36rem] rounded-full blur-[120px] opacity-40"
              style={{ background: "radial-gradient(circle, hsl(var(--vibrant-1) / 0.5), transparent 70%)" }}
            />
            <div
              className="absolute bottom-0 right-1/4 w-[32rem] h-[32rem] rounded-full blur-[120px] opacity-35"
              style={{ background: "radial-gradient(circle, hsl(var(--vibrant-2) / 0.45), transparent 70%)" }}
            />
          </div>
          <div className="relative z-10 container mx-auto px-6 text-center">
            <h2 className="text-3xl md:text-4xl font-serif font-medium text-primary-foreground mb-4">
              Ready to{" "}
              <span
                className="italic bg-clip-text text-transparent"
                style={{
                  backgroundImage:
                    "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 60%, hsl(var(--vibrant-3)) 100%)",
                }}
              >
                Streamline Your Business?
              </span>
            </h2>
            <p className="text-gold-light/80 font-sans mb-4 max-w-xl mx-auto">
              Join event professionals who trust EventQuo to run their day-to-day. See it in action with a personalized demo.
            </p>
            <p className="text-cream/70 font-sans text-sm mb-8">
              14-day free trial · No credit card required · Cancel anytime
            </p>
            <Link
              to={ROUTES.demo}
              className="inline-flex items-center gap-2 px-10 py-4 text-action-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-md shadow-lg shadow-[hsl(var(--vibrant-1)/0.4)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.5)] hover:-translate-y-0.5 transition-all"
              style={{
                background:
                  "linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--action)) 50%, hsl(var(--vibrant-2)) 100%)",
              }}
            >
              Book Your Demo <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default Index;
