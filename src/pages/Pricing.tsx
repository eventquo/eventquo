import { useState, useMemo } from "react";
import SEO from "@/components/SEO";
import { motion } from "framer-motion";
import { Check, X, CheckCircle2, ArrowRight, DollarSign, Clock, Users, Rocket, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { PLAN_TIERS, detectUserCountry, getUserCurrencySymbol } from "@/hooks/useAuth";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

/* ── Competitor comparison data ── */
const competitors = [
  { name: "HoneyBook", monthly: 39, note: "Essentials plan" },
  { name: "Dubsado", monthly: 55, note: "Premier plan" },
  { name: "Aisle Planner", monthly: 79, note: "Professional plan" },
  { name: "Planning Pod", monthly: 69, note: "Business plan" },
];

const eventQuoPrice = PLAN_TIERS.package_two.price;

/* ── Feature comparison ── */
interface FeatureRow {
  label: string;
  values: (boolean | string)[];
}

const packages = [
  { id: "package_one", name: "Starter", price: PLAN_TIERS.package_one.price, yearlyPrice: PLAN_TIERS.package_one.yearly_price },
  { id: "package_two", name: "Professional", price: PLAN_TIERS.package_two.price, yearlyPrice: PLAN_TIERS.package_two.yearly_price, featured: true },
  { id: "package_three", name: "Business", price: PLAN_TIERS.package_three.price, yearlyPrice: PLAN_TIERS.package_three.yearly_price },
];

const featureRows: FeatureRow[] = [
  { label: "Active Projects", values: ["3", "Unlimited", "Unlimited"] },
  { label: "Team Seats", values: ["1", "3", "10"] },
  { label: "Contacts & Leads", values: ["Unlimited", "Unlimited", "Unlimited"] },
  { label: "Client Portal & To-Do Lists", values: [true, true, true] },
  { label: "Booking Links", values: [true, true, true] },
  { label: "Stripe Payment Processing", values: [true, true, true] },
  { label: "Email Sync (Gmail/IMAP)", values: [true, true, true] },
  { label: "CAD Seating Planner & Floorplans", values: [false, true, true] },
  { label: "Omnichannel Inbox (SMS & Dialer)", values: [false, true, true] },
  { label: "Vendor Portals & Ratings", values: [false, true, true] },
  { label: "Design Approvals", values: [false, true, true] },
  { label: "Task Flow Automations", values: [false, false, true] },
  { label: "Advanced Analytics in Every Module", values: [false, false, true] },
  { label: "Staff Portals & Scheduling", values: [false, false, true] },
  { label: "Custom Branding & White-Labeling", values: [false, false, true] },
  { label: "Custom Domain Mapping", values: [false, false, true] },
  { label: "Mass Email Outreach", values: [false, false, true] },
  { label: "Remove “Powered by EventQuo” Branding", values: [false, false, true] },
];

/* ── Savings stats ── */
const savingsStats = [
  { icon: DollarSign, value: `$${Math.round((competitors.reduce((s, c) => s + c.monthly, 0) / competitors.length - eventQuoPrice) * 12)}+`, label: "Saved per year vs. competitors", desc: "Compared to mid-tier competitor pricing" },
  { icon: Clock, value: "10+ hrs", label: "Saved per week", desc: "Automated invoicing, forms & workflows" },
  { icon: Users, value: "Free", label: "Client portal included", desc: "Most competitors charge extra" },
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.15 },
  }),
};

const Pricing = () => {
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const country = useMemo(() => detectUserCountry(), []);
  const currencySymbol = useMemo(() => getUserCurrencySymbol(), []);

  const handleBook = async (packageId: string) => {
    setLoadingId(packageId);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { packageId, country, interval: billingInterval === "yearly" ? "yearly" : "monthly" },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (e) {
      console.error("Checkout error:", e);
    }
    setLoadingId(null);
  };

  const avgCompetitor = competitors.reduce((s, c) => s + c.monthly, 0) / competitors.length;
  const yearlySavings = Math.round((avgCompetitor - eventQuoPrice) * 12);

  return (
    <>
      <SEO
        title="Pricing — Save Money with EventQuo | Event Planning CRM"
        description={`EventQuo starts at $${PLAN_TIERS.package_one.price}/mo — save $${yearlySavings}+ per year compared to HoneyBook, Dubsado & others. All-in-one event CRM with no hidden fees.`}
        path="/event-planner-crm-pricing"
      />

      <Navbar />

      <main>
        {/* ─── HERO (dark) ─── */}
        <section className="relative min-h-[55vh] flex items-center justify-center overflow-hidden bg-primary">
          <div className="relative z-10 container mx-auto px-6 text-center py-32">
            <motion.p
              className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6 }}
            >
              <Rocket className="w-3.5 h-3.5 inline mr-1.5" /> Startup Founder Pricing
            </motion.p>
            <motion.h1
              className="text-4xl md:text-5xl lg:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight max-w-3xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
            >
              Lock In Today's Prices —{" "}
              <span className="text-accent italic text-gray-500">Before They Go Up</span>
            </motion.h1>
            <motion.p
              className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.5 }}
            >
              We're a startup keeping prices low to grow alongside early adopters like you.
              These rates won't last forever — but sign up now and{" "}
              <strong className="text-primary-foreground">your price is locked in for life</strong>.
            </motion.p>
            <motion.div
              className="mt-6 inline-flex items-center gap-2 text-accent font-sans text-sm font-medium"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.7 }}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Founder pricing guaranteed — we'll honor your rate forever</span>
            </motion.div>
          </div>
        </section>

        {/* ─── SAVINGS STATS (light) ─── */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6">
            <div className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
              {savingsStats.map((stat, i) => (
                <motion.div
                  key={stat.label}
                  className="text-center p-8 rounded-sm border border-border bg-card"
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  custom={i}
                  variants={fadeUp}
                >
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-accent/10 mb-4">
                    <stat.icon className="w-6 h-6 text-accent" />
                  </div>
                  <p className="text-3xl font-serif font-semibold text-foreground">{stat.value}</p>
                  <p className="text-sm font-sans font-medium text-foreground mt-1">{stat.label}</p>
                  <p className="text-xs font-sans text-muted-foreground mt-1">{stat.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ─── COMPETITOR COMPARISON (dark) ─── */}
        <section className="py-20 md:py-28 bg-primary">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-12"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Compare & Save
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-3">
                See How Much You'll Save
              </h2>
              <p className="text-primary-foreground/70 font-sans max-w-xl mx-auto">
                Compared to other popular event planning platforms, EventQuo Professional saves you real money every month.
              </p>
            </motion.div>

            <div className="max-w-3xl mx-auto grid sm:grid-cols-2 gap-4">
              {competitors.map((comp, i) => {
                const savings = comp.monthly - eventQuoPrice;
                const savingsPercent = Math.round((savings / comp.monthly) * 100);
                return (
                  <motion.div
                    key={comp.name}
                    className="flex items-center justify-between p-5 rounded-sm bg-primary-foreground/5 border border-primary-foreground/10"
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.08 }}
                  >
                    <div>
                      <p className="text-sm font-sans font-semibold text-primary-foreground">{comp.name}</p>
                      <p className="text-xs text-primary-foreground/50 font-sans">{comp.note}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-serif font-semibold text-primary-foreground line-through decoration-destructive/60">
                        ${comp.monthly}/mo
                      </p>
                      <p className="text-xs font-sans font-bold text-accent">
                        Save ${savings.toFixed(2)}/mo ({savingsPercent}%)
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            <motion.div
              className="text-center mt-10"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              transition={{ delay: 0.3 }}
            >
              <p className="text-primary-foreground/60 font-sans text-sm mb-1">EventQuo Professional</p>
              <p className="text-4xl font-serif font-semibold text-accent">{currencySymbol}{eventQuoPrice}/mo</p>
              <p className="text-xs text-primary-foreground/50 font-sans mt-1">
                Save up to {currencySymbol}{yearlySavings}+ per year
              </p>
            </motion.div>
          </div>
        </section>

        {/* ─── COMPETITOR FEATURE MATRIX ─── */}
        <section className="py-20 md:py-28 bg-background relative overflow-hidden">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/4 right-0 w-[500px] h-[500px] bg-accent/5 rounded-full blur-3xl" />
            <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-primary/5 rounded-full blur-3xl" />
          </div>

          <div className="container mx-auto px-6 relative">
            <motion.div
              className="text-center mb-14"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Feature-by-Feature
              </p>
              <h2 className="text-3xl md:text-5xl font-serif font-light text-foreground mb-4 tracking-tight">
                Everything Included.
                <span className="italic text-accent text-gray-500"> One Price.</span>
              </h2>
              <p className="text-muted-foreground font-sans max-w-xl mx-auto">
                Every feature on the EventQuo Business plan — at less than half what competitors charge for a fraction of the toolkit.
              </p>
            </motion.div>

            <motion.div
              className="max-w-6xl mx-auto"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              {(() => {
                const compCols = ["HoneyBook", "Dubsado", "Aisle Planner", "PlanningPod", "Timeline Genius"];
                const eqCol = "EventQuo";
                const rows: { label: string; values: boolean[] }[] = [
                  { label: "Unlimited Contacts", values: [true, true, true, true, true, true] },
                  { label: "Unlimited Events", values: [true, true, false, false, true, true] },
                  { label: "Email Builder", values: [true, true, true, true, true, true] },
                  { label: "Mass Emailing", values: [true, false, false, false, false, true] },
                  { label: "Lead Capture Forms", values: [true, true, true, true, false, true] },
                  { label: "Sales Pipeline", values: [true, true, true, true, false, true] },
                  { label: "Appointments / Booking Creator", values: [true, true, false, false, false, true] },
                  { label: "Contracts", values: [true, true, true, true, false, true] },
                  { label: "Accounting / Invoicing", values: [true, true, true, true, false, true] },
                  { label: "Event Budgets", values: [true, false, true, true, false, true] },
                  { label: "Seating Charts", values: [false, false, true, true, false, true] },
                  { label: "Guest Lists", values: [true, false, true, true, false, true] },
                  { label: "Email Sync", values: [true, true, false, true, false, true] },
                  { label: "Business Phone Line", values: [false, false, false, false, false, true] },
                  { label: "SMS Notifications", values: [true, false, false, false, true, true] },
                  { label: "Automations", values: [true, true, false, true, true, true] },
                  { label: "AI (Priority Leads / Smart Replies)", values: [true, false, false, false, false, true] },
                  { label: "Client Portals", values: [true, true, true, true, true, true] },
                  { label: "In-App Dialer", values: [false, false, false, false, false, true] },
                ];
                const businessPrice = PLAN_TIERS.package_three.price;
                const prices = ["$149", "$55", "$229", "$149", "$55", `${currencySymbol}${businessPrice}`];
                const allCols = [...compCols, eqCol];

                return (
                  <div className="relative rounded-2xl bg-card/50 backdrop-blur-sm border border-border/60 shadow-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm border-separate border-spacing-0 min-w-[860px]">
                        <thead>
                          <tr>
                            <th className="text-left px-6 py-6 font-sans font-medium text-[10px] tracking-[0.25em] uppercase text-muted-foreground border-b border-border/60 w-[210px]">
                              Feature
                            </th>
                            {allCols.map((name) => {
                              const isEq = name === eqCol;
                              return (
                                <th
                                  key={name}
                                  className={`text-center px-3 py-6 font-sans border-b border-border/60 relative ${
                                    isEq ? "" : "text-muted-foreground/70"
                                  }`}
                                >
                                  {isEq ? (
                                    <div className="relative">
                                      <div className="absolute -inset-x-2 -inset-y-3 bg-gradient-to-b from-accent/20 to-accent/5 rounded-t-xl border-x border-t border-accent/30" />
                                      <div className="relative flex flex-col items-center gap-1.5">
                                        <span className="text-[9px] font-bold tracking-[0.2em] uppercase text-accent-foreground bg-accent shadow-md shadow-accent/40 px-2.5 py-1 rounded-full">
                                          ★ Recommended
                                        </span>
                                        <span className="text-base font-serif font-semibold text-foreground">
                                          EventQuo
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[12px] font-medium tracking-wide">{name}</span>
                                  )}
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr key={row.label} className="group transition-colors hover:bg-muted/30">
                              <td className="px-6 py-3.5 font-sans text-[13px] font-medium text-foreground border-b border-border/30">
                                {row.label}
                              </td>
                              {row.values.map((val, ci) => {
                                const isEq = ci === row.values.length - 1;
                                return (
                                  <td
                                    key={ci}
                                    className={`text-center px-3 py-3.5 border-b border-border/30 relative ${
                                      isEq ? "bg-accent/[0.06] border-x border-x-accent/20" : ""
                                    }`}
                                  >
                                    {val ? (
                                      isEq ? (
                                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent shadow-md shadow-accent/40">
                                          <Check className="w-3.5 h-3.5 text-accent-foreground" strokeWidth={3.5} />
                                        </span>
                                      ) : (
                                        <Check className="w-4 h-4 mx-auto text-foreground/40" strokeWidth={2.5} />
                                      )
                                    ) : (
                                      <span className="inline-block w-3 h-[2px] bg-muted-foreground/30 rounded-full" />
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                          <tr>
                            <td className="px-6 pt-6 pb-6 font-sans font-semibold text-foreground text-[11px] tracking-[0.2em] uppercase">
                              Starting at
                            </td>
                            {prices.map((p, idx) => {
                              const isEq = idx === prices.length - 1;
                              return (
                                <td
                                  key={idx}
                                  className={`text-center px-3 pt-6 pb-6 ${
                                    isEq
                                      ? "bg-gradient-to-b from-accent/15 to-accent/5 border-x border-b border-accent/30 rounded-b-xl"
                                      : ""
                                  }`}
                                >
                                  {isEq ? (
                                    <div className="flex flex-col items-center">
                                      <span className="text-3xl font-serif font-bold leading-none px-3 py-1 rounded-md bg-accent text-accent-foreground shadow-md shadow-accent/40">
                                        {p}
                                      </span>
                                      <span className="text-[10px] text-muted-foreground font-sans mt-1.5">/month</span>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col items-center">
                                      <span className="text-lg font-serif text-muted-foreground/60 line-through decoration-1">
                                        {p}
                                      </span>
                                      <span className="text-[10px] text-muted-foreground/50 font-sans mt-1.5">/month</span>
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </motion.div>

            <motion.div
              className="text-center mt-10"
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
            >
              <p className="text-sm text-muted-foreground font-sans max-w-2xl mx-auto mb-6">
                One platform. Every feature event planners actually need — at a fraction of what the competition charges.
              </p>
              <Link
                to="/auth"
                className="inline-flex items-center gap-2 px-7 py-3 bg-accent text-accent-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Free Trial <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </motion.div>
          </div>
        </section>

        {/* ─── PLAN CARDS (cream/muted) ─── */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-8"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 text-accent-foreground text-[10px] font-sans font-bold tracking-widest uppercase mb-4">
                🔒 Founder Rates — Locked In For Life
              </span>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-3">
                Startup Pricing That Won't Last
              </h2>
              <p className="text-muted-foreground font-sans">
                These are our introductory prices. Sign up today and this rate is yours forever — guaranteed.
              </p>
            </motion.div>

            {/* Billing toggle */}
            <div className="flex justify-center mb-10">
              <div className="flex items-center gap-2 bg-background rounded-full p-1 shadow-sm">
                <button
                  onClick={() => setBillingInterval("monthly")}
                  className={`px-5 py-2 text-xs font-sans font-semibold tracking-wider uppercase rounded-full transition-colors ${
                    billingInterval === "monthly"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Monthly
                </button>
                <button
                  onClick={() => setBillingInterval("yearly")}
                  className={`px-5 py-2 text-xs font-sans font-semibold tracking-wider uppercase rounded-full transition-colors relative ${
                    billingInterval === "yearly"
                      ? "bg-primary text-primary-foreground shadow-sm"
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

            {/* Plan cards */}
            <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {packages.map((pkg, i) => {
                const displayPrice = billingInterval === "yearly" ? pkg.yearlyPrice : pkg.price;
                const perMonthYearly = pkg.yearlyPrice / 12;
                const tierFeatures = featureRows
                  .filter((r) => r.values[i] !== false)
                  .map((r) => (typeof r.values[i] === "string" ? `${r.values[i]} ${r.label}` : r.label));

                return (
                  <motion.div
                    key={pkg.id}
                    className={`relative bg-background border rounded-sm p-8 flex flex-col ${
                      pkg.featured ? "border-accent shadow-lg md:scale-105" : "border-border"
                    }`}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    custom={i + 1}
                    variants={fadeUp}
                  >
                    {pkg.featured && (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-accent text-accent-foreground text-xs font-sans font-bold tracking-widest uppercase rounded-full whitespace-nowrap">
                        Best Value — Founder Rate
                      </span>
                    )}
                    <h3 className="text-xl font-serif font-medium text-foreground">{pkg.name}</h3>
                    <div className="mt-4 mb-1">
                      <span className="text-4xl font-serif font-semibold text-foreground">{currencySymbol}{displayPrice.toFixed(2)}</span>
                      <span className="text-muted-foreground font-sans text-sm">/{billingInterval === "yearly" ? "yr" : "mo"}</span>
                    </div>
                    {billingInterval === "yearly" ? (
                      <div className="mb-6">
                        <span className="text-xs font-sans text-muted-foreground">
                          {currencySymbol}{perMonthYearly.toFixed(2)}/mo · <span className="text-accent-foreground font-semibold line-through decoration-muted-foreground/50">{currencySymbol}{(pkg.price * 12).toFixed(2)}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="mb-6" />
                    )}
                    <ul className="space-y-3 mb-8 flex-1">
                      {tierFeatures.map((f) => (
                        <li key={f} className="flex items-start gap-2 text-sm font-sans text-foreground">
                          <CheckCircle2 className="w-4 h-4 text-accent-foreground shrink-0 mt-0.5" /> {f}
                        </li>
                      ))}
                    </ul>
                    <Link
                      to="/auth"
                      className={`block text-center py-3 font-sans font-semibold text-xs tracking-widest uppercase rounded-sm transition-colors ${
                        pkg.featured
                          ? "bg-accent text-accent-foreground hover:bg-accent/90"
                          : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}
                    >
                      Lock In This Price
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ─── FEATURE TABLE (light) ─── */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-12"
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Compare Plans
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Full Feature Comparison
              </h2>
            </motion.div>

            <motion.div
              className="max-w-5xl mx-auto"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className="text-left px-6 py-5 font-sans font-semibold text-[10px] tracking-[0.2em] uppercase text-muted-foreground bg-muted rounded-tl-xl border-b border-border">
                        Feature
                      </th>
                      {packages.map((pkg, idx) => (
                        <th
                          key={pkg.id}
                          className={`text-center px-6 py-5 font-sans font-semibold text-[10px] tracking-[0.2em] uppercase border-b border-border bg-muted ${
                            idx === packages.length - 1 ? "rounded-tr-xl" : ""
                          } ${pkg.featured ? "text-foreground font-bold" : "text-muted-foreground"}`}
                        >
                          <span className={pkg.featured ? "relative" : ""}>
                            {pkg.name}
                            {pkg.featured && (
                              <span className="absolute -bottom-1.5 left-0 right-0 h-0.5 bg-foreground rounded-full" />
                            )}
                          </span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {featureRows.map((row, i) => (
                      <tr
                        key={row.label}
                        className="group transition-colors hover:bg-muted/30"
                      >
                        <td className={`px-6 py-4 font-sans text-[13px] font-normal text-muted-foreground border-b border-border/50 ${
                          i === featureRows.length - 1 ? "rounded-bl-xl" : ""
                        }`}>
                          {row.label}
                        </td>
                        {row.values.map((val, j) => (
                          <td
                            key={j}
                            className={`text-center px-6 py-4 border-b border-border/50 ${
                              i === featureRows.length - 1 && j === row.values.length - 1 ? "rounded-br-xl" : ""
                            }`}
                          >
                            {val === true ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent/10">
                                <Check className="w-3.5 h-3.5 text-accent-foreground" />
                              </span>
                            ) : val === false ? (
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted">
                                <X className="w-3.5 h-3.5 text-muted-foreground/40" />
                              </span>
                            ) : (
                              <span className="text-[13px] font-sans font-medium text-foreground">{val}</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-center text-xs text-muted-foreground mt-6">
                All plans include a 14-day free trial. No credit card required. Your founder rate is honored for as long as you remain a member.
              </p>
            </motion.div>
          </div>
        </section>

        {/* ─── CTA (dark) ─── */}
        <section className="py-20 md:py-28 bg-primary text-center">
          <div className="container mx-auto px-6">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              custom={0}
              variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">
                Get Started
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
                Today's Price. Yours Forever.
              </h2>
              <p className="text-primary-foreground/70 font-sans mb-4 max-w-xl mx-auto tracking-wide">
                We're growing fast, and these introductory founder prices won't be around much longer. Lock yours in today and we'll honor it for life.
              </p>
              <p className="text-accent font-sans text-sm font-medium mb-8">
                🔒 No surprise price increases — ever.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  to="/auth?tab=signup"
                  className="inline-flex items-center gap-2 px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
                >
                  Start Free Trial <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/book-demo-event-planner-crm"
                  className="inline-flex items-center gap-2 px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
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
};

export default Pricing;
