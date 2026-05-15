import { useState, useEffect } from "react";
import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { motion } from "framer-motion";
import { CheckCircle2, Users, Clock, Bug, Sparkles, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, Link } from "react-router-dom";
import { toast } from "sonner";
import { logFormAttempt } from "@/lib/logFormAttempt";
// laptop mockup removed — using actual screenshot instead
import screenshotDashboard from "@/assets/screenshot-admin-dashboard.png";
import screenshotClientPortal from "@/assets/screenshot-client-portal.png";
import screenshotAdminEvent from "@/assets/screenshot-admin-event.png";

const perks = [
  { icon: Shield, text: "Free Starter Package for life ($15.95/mo value)" },
  { icon: Sparkles, text: "OR 50% OFF any higher tier, forever" },
  { icon: Users, text: "Full Business tier access during beta (6 months)" },
  { icon: Bug, text: "Shape the product with direct feedback" },
];

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.15 },
  }),
};

const BetaSignup = () => {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [spotsLeft, setSpotsLeft] = useState<number | null>(null);
  const [soldOut, setSoldOut] = useState(false);
  const [displayMax, setDisplayMax] = useState<number>(25);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  useEffect(() => {
    const fetchSpots = async () => {
      const [{ data: settings }, { data: countData }] = await Promise.all([
        supabase.from("beta_settings" as any).select("max_testers").limit(1).single(),
        supabase.rpc("get_active_beta_count" as any),
      ]);
      const max = (settings as any)?.max_testers ?? 25;
      const count = (countData as number) ?? 0;
      const remaining = max - count;
      setDisplayMax(max);
      setSpotsLeft(remaining > 0 ? remaining : 0);
      if (count >= max) {
        navigate("/beta-full");
        return;
      }
    };
    fetchSpots();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const { data, error } = await supabase.functions.invoke("beta-signup", {
        body: { full_name: fullName, email, company_name: companyName },
      });

      if (error) throw error;
      if (data?.error) {
        if (data.error.includes("full")) {
          navigate("/beta-full");
        } else {
          toast.error(data.error);
        }
        return;
      }

      // Auto-send OTP confirmation email
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: window.location.origin + "/signup-confirm?type=beta&confirmed=true",
          data: { org_name: companyName || undefined },
        },
      });

      if (otpError) {
        toast.error("Spot claimed but we couldn't send the confirmation email. Please sign up at the login page.");
        navigate("/auth");
        return;
      }

      logFormAttempt({ form_name: "Beta Signup", form_data: { email, full_name: fullName, company_name: companyName }, status: "success" });
      navigate(`/signup-confirm?type=beta`);
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
      logFormAttempt({ form_name: "Beta Signup", form_data: { email, full_name: fullName }, status: "error", error_message: err.message || "Unknown error" });
    } finally {
      setSubmitting(false);
    }
  };

  const signupFormContent = (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm font-sans font-medium text-foreground mb-1.5">
          Full Name *
        </label>
        <input
          type="text"
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="w-full px-4 py-3 border border-border rounded-sm bg-background text-foreground font-sans text-base focus:outline-none focus:ring-2 focus:ring-accent/50"
          placeholder="Jane Smith"
        />
      </div>
      <div>
        <label className="block text-sm font-sans font-medium text-foreground mb-1.5">
          Email *
        </label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-4 py-3 border border-border rounded-sm bg-background text-foreground font-sans text-base focus:outline-none focus:ring-2 focus:ring-accent/50"
          placeholder="jane@example.com"
        />
      </div>
      <div>
        <label className="block text-sm font-sans font-medium text-foreground mb-1.5">
          Company / Business Name
        </label>
        <input
          type="text"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          className="w-full px-4 py-3 border border-border rounded-sm bg-background text-foreground font-sans text-base focus:outline-none focus:ring-2 focus:ring-accent/50"
          placeholder="Bloom Events Co."
        />
      </div>
      <label className="flex items-start gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={acceptedTerms}
          onChange={(e) => setAcceptedTerms(e.target.checked)}
          required
          className="mt-0.5 w-4 h-4 rounded border-border text-accent focus:ring-accent"
        />
        <span className="text-xs font-sans text-muted-foreground leading-relaxed">
          I agree to the{" "}
          <Link to="/terms-and-conditions" target="_blank" className="text-accent underline hover:no-underline">
            Terms &amp; Conditions
          </Link>{" "}
          and{" "}
          <Link to="/privacy-policy" target="_blank" className="text-accent underline hover:no-underline">
            Privacy Policy
          </Link>
        </span>
      </label>
      <button
        type="submit"
        disabled={submitting || !acceptedTerms}
        className="w-full py-4 bg-accent text-accent-foreground font-sans font-bold text-sm tracking-widest uppercase rounded-sm hover:bg-[hsl(var(--gold-dark))] transition-colors disabled:opacity-50"
      >
        {submitting ? "Claiming…" : "🚀 Claim My Beta Spot"}
      </button>
      <p className="text-xs text-muted-foreground font-sans text-center">
        You'll create your account on the next step. No credit card required.
      </p>
    </form>
  );

  return (
    <>
      <SEO
        title="Beta Program | EventQuo — Free Access for Life"
        description="Claim one of 25 beta spots to get EventQuo's Base Package FREE for life, or 50% off any higher tier. Limited spots available."
        path="/beta-signup-event-planning-crm"
      />

      <Navbar />
      <main>
        {/* Hero with Form at Top */}
        <section className="relative py-20 md:py-28 bg-primary overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary to-accent/20 opacity-90" />
          <div className="container mx-auto px-6 relative z-10">
            <div className="grid lg:grid-cols-2 gap-12 items-center max-w-6xl mx-auto">
              {/* Left: copy */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                <span className="inline-block px-4 py-1.5 mb-6 bg-accent/20 text-accent font-sans text-xs font-bold tracking-[0.2em] uppercase rounded-full border border-accent/30">
                  🚀 Limited Beta — {spotsLeft !== null ? `${spotsLeft} spots left` : "Loading…"}
                </span>
                <h1 className="text-3xl md:text-4xl lg:text-5xl font-serif font-medium text-primary-foreground leading-tight mb-6">
                  WANTED: {displayMax} Planners to Test EventQuo
                  <span className="block text-accent mt-2">(Free Access for Life)</span>
                </h1>
                <p className="text-lg text-primary-foreground/80 font-sans leading-relaxed">
                  Calling all Event and Wedding Planners! We are looking for exactly 25 people to beta test the brand-new EventQuo CRM.
                </p>
              </motion.div>

              {/* Right: form */}
              <motion.div
                className="bg-card border border-border rounded-sm p-8 shadow-2xl"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 }}
              >
                <div className="text-center mb-6">
                  <div className="flex items-center justify-center gap-2 mb-2">
                    <Clock className="w-4 h-4 text-accent" />
                    <span className="text-sm font-sans font-bold text-accent uppercase tracking-wider">
                      {`${spotsLeft ?? "…"} of ${displayMax} Spots Remaining`}
                    </span>
                  </div>
                  <h2 className="text-xl font-serif font-medium text-foreground">
                    Secure Your Spot Now
                  </h2>
                </div>
                {signupFormContent}
              </motion.div>
            </div>
          </div>
        </section>

        {/* Laptop Mockup Section */}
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
                Your All-in-One Platform
              </p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
                Stop Juggling Spreadsheets, Missed Emails & Late Payments
              </h2>
              <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
                If you're tired of balancing a dozen different spreadsheets, missed email threads with vendors, and chasing down client payments — this is your chance to solve it <strong className="text-accent">for free</strong>.
              </p>
            </motion.div>
            <motion.div
              className="rounded-lg overflow-hidden"
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
            >
              <img
                src={screenshotDashboard}
                alt="EventQuo CRM admin dashboard showing revenue, contacts, and event overview"
                className="w-full h-auto rounded-lg shadow-2xl border border-border"
                loading="lazy"
              />
            </motion.div>
          </div>
        </section>

        {/* Perks / Offer */}
        <section className="py-20 bg-muted">
          <div className="container mx-auto px-6 max-w-4xl">
            <motion.div
              className="bg-card border border-accent/30 rounded-sm p-8 md:p-12 shadow-lg"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h3 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">
                In Exchange for Your Feedback, You Get:
              </h3>
              <p className="text-muted-foreground font-sans text-center mb-8">
                Beta Founder Status — a lifetime perk:
              </p>

              <div className="grid sm:grid-cols-2 gap-6">
                {perks.map((perk, i) => (
                  <motion.div
                    key={perk.text}
                    className="flex items-start gap-4"
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                  >
                    <div className="w-10 h-10 rounded-sm bg-accent/10 flex items-center justify-center shrink-0 mt-0.5">
                      <perk.icon className="w-5 h-5 text-accent" />
                    </div>
                    <p className="text-foreground font-sans">{perk.text}</p>
                  </motion.div>
                ))}
              </div>

              <div className="mt-8 pt-8 border-t border-border">
                <p className="text-sm text-muted-foreground font-sans text-center">
                  EventQuo is the all-in-one hub for client logins, vendor coordination, budget tracking, and Stripe-integrated billing.
                </p>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Dashboard Screenshot */}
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
                  Your Command Center
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  Everything You Need, One Dashboard
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Track revenue, monitor your contact pipeline, view upcoming events, and manage your entire business at a glance.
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
                  src={screenshotDashboard}
                  alt="EventQuo admin dashboard showing revenue, contacts, events, and pipeline overview"
                  className="w-full h-auto"
                  loading="lazy"
                />
              </motion.div>
            </div>
          </div>
        </section>

        {/* Event Builder Screenshot */}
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
                  src={screenshotAdminEvent}
                  alt="EventQuo event detail page with itinerary builder and vendor management"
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
                  Event Management
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  Build Beautiful Itineraries
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Create detailed day-of timelines with time blocks, assign vendors, manage budgets, upload files, and send agreements — all from one event page.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Client Portal Screenshot */}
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
                  Client Experience
                </p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                  A Portal Your Clients Will Love
                </h2>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Your clients get their own branded portal where they can view their itinerary, see vendor contacts, download documents, sign agreements, and complete forms.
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
                  src={screenshotClientPortal}
                  alt="EventQuo client portal showing a wedding event itinerary"
                  className="w-full h-auto"
                  loading="lazy"
                />
              </motion.div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-16 bg-muted">
          <div className="container mx-auto px-6 max-w-3xl">
            <h2 className="text-2xl font-serif font-medium text-foreground text-center mb-10">How Beta Works</h2>
            <div className="space-y-6">
              {[
                { step: "1", title: "Claim Your Spot", desc: `Fill out the form above. Only ${displayMax} spots available.` },
                { step: "2", title: "Get Full Access", desc: "Enjoy Business tier (our top tier) for 6 months while you test and give feedback." },
                { step: "3", title: "Submit Bugs & Feedback", desc: "Actively report bugs to maintain your Beta Founder status." },
                { step: "4", title: "Keep Your Lifetime Perk", desc: "After 6 months, keep Starter free forever — or choose a higher tier at 50% off for life." },
              ].map((item, i) => (
                <motion.div
                  key={item.step}
                  className="flex gap-4 items-start"
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                >
                  <div className="w-10 h-10 rounded-full bg-accent text-accent-foreground flex items-center justify-center font-serif font-bold text-lg shrink-0">
                    {item.step}
                  </div>
                  <div>
                    <h3 className="font-serif font-medium text-foreground text-lg">{item.title}</h3>
                    <p className="text-muted-foreground font-sans text-sm">{item.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom CTA with form */}
        <section id="signup" className="py-20 bg-primary">
          <div className="container mx-auto px-6 max-w-lg">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-center mb-8"
            >
              <h2 className="text-2xl md:text-3xl font-serif font-medium text-primary-foreground mb-4">
                Don't Miss Out — This Offer Won't Come Back
              </h2>
              <p className="text-primary-foreground/70 font-sans mb-6">
                We only have {displayMax} spots for Beta Founders. Once they're gone, this lifetime deal closes permanently.
              </p>
            </motion.div>
            <div className="bg-card border border-border rounded-sm p-8 shadow-2xl">
              <div className="text-center mb-4">
                <div className="flex items-center justify-center gap-2 mb-2">
                  <Clock className="w-4 h-4 text-accent" />
                  <span className="text-sm font-sans font-bold text-accent uppercase tracking-wider">
                    {`${spotsLeft ?? "…"} of ${displayMax} Spots Remaining`}
                  </span>
                </div>
              </div>
              {signupFormContent}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default BetaSignup;
