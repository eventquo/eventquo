import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarCheck, Users, CreditCard, BarChart3, Shield, Zap, CheckCircle2 } from "lucide-react";
import { PLAN_TIERS } from "@/hooks/useAuth";
import { ROUTES } from "@/lib/routes";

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
    features: ["Up to 5 active events", "50 contacts", "Basic itinerary builder", "Email support"],
  },
  {
    key: "package_two" as const,
    popular: true,
    features: ["Up to 25 active events", "500 contacts", "Client portal", "Payment tracking", "Priority support"],
  },
  {
    key: "package_three" as const,
    features: ["Unlimited events & contacts", "Advanced analytics", "White-label options", "Dedicated support"],
  },
];

const Index = () => {
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const { user, role, loading } = useAuth();

  // Redirect logged-in users to their dashboard
  if (!loading && user && role) {
    if (role === "super_admin" || role === "admin") return <Navigate to="/admin" replace />;
    if (role === "vendor") return <Navigate to="/vendor-portal" replace />;
    if (role === "staff") return <Navigate to="/staff" replace />;
    if (role === "client") return <Navigate to="/portal" replace />;
  }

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
                Get In Early — Before Prices Go Up
              </h2>
              <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
                We're building the best CRM for event planners. Early adopters get today's startup pricing locked in forever — no matter how much we grow.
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
                  <div className="w-12 h-12 rounded-sm bg-accent/10 flex items-center justify-center mb-4">
                    <f.icon className="w-6 h-6 text-accent" />
                  </div>
                  <h3 className="text-lg font-serif font-medium text-foreground mb-2">{f.title}</h3>
                  <p className="text-muted-foreground font-sans text-sm">{f.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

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
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 text-accent text-[10px] font-sans font-bold tracking-widest uppercase mb-4">
                🔒 Founder Pricing — Locked In For Life
              </span>
              <h2 className="text-3xl md:text-4xl font-serif font-medium text-foreground mb-4">
                Startup Pricing That Won't Last
              </h2>
              <p className="text-muted-foreground font-sans">
                These are our lowest prices ever. Sign up now and you'll keep this rate forever — even when we raise prices.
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
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-accent text-accent-foreground text-xs font-sans font-bold tracking-widest uppercase rounded-full whitespace-nowrap">
                        Best Value — Founder Rate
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
                      className={`block text-center py-3 font-sans font-semibold text-xs tracking-widest uppercase rounded-sm transition-colors ${
                        td.popular
                          ? "bg-accent text-accent-foreground hover:bg-gold-dark"
                          : "bg-primary text-primary-foreground hover:bg-navy-light"
                      }`}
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
        <section className="py-24 bg-primary">
          <div className="container mx-auto px-6 text-center">
            <h2 className="text-3xl md:text-4xl font-serif font-medium text-primary-foreground mb-4">
              Today's Price. Yours Forever.
            </h2>
            <p className="text-gold-light/80 font-sans mb-4 max-w-xl mx-auto">
              We're a startup, and these introductory prices won't last. Lock in your founder rate today — we'll honor it for as long as you're a member.
            </p>
            <p className="text-accent/80 font-sans text-sm mb-8">
              🔒 Founder price guarantee — no surprise increases, ever.
            </p>
            <Link
              to={ROUTES.demo}
              className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-gold-dark transition-colors"
            >
              Book Your Demo
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default Index;
