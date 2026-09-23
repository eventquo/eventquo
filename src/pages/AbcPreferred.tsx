import { useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Copy, Check, Loader2, Sparkles } from "lucide-react";
import eqLogo from "@/assets/eventquo-logo-white.png.asset.json";
import abcLogo from "@/assets/abc-logo.png.asset.json";

// Sun Jul 19 2026 11:59 PM EST = 2026-07-20 03:59 UTC (EDT is UTC-4 in July)
const EXPIRY_UTC = new Date("2026-07-20T03:59:00Z").getTime();
const PROMO_CODE = "ABCPREFERRED";
const CHECKOUT_URL = "https://app.eventquo.com";

type Plan = {
  key: "starter" | "professional" | "business";
  name: string;
  tagline: string;
  monthly: number;
  discounted: number;
  features: string[];
  highlight?: boolean;
};

const PLANS: Plan[] = [
  {
    key: "starter",
    name: "Starter",
    tagline: "For planners just getting started",
    monthly: 29,
    discounted: 10.15,
    features: [
      "3 Active Projects",
      "1 Team Seat",
      "Unlimited Contacts & Leads",
      "Client Portal & To-Do Lists",
      "Booking Links",
      "Stripe Payment Processing",
      "Email Sync (Gmail/IMAP)",
    ],
  },
  {
    key: "professional",
    name: "Professional",
    tagline: "For growing wedding businesses",
    monthly: 49,
    discounted: 17.15,
    features: [
      "Unlimited Events",
      "3 Team Seats",
      "Unlimited Contacts & Leads",
      "Client Portal & To-Do Lists",
      "Booking Links",
      "Stripe Payment Processing",
      "Email Sync (Gmail/IMAP)",
      "CAD Seating Planner & Floorplans",
      "Omnichannel Inbox (Messages & Dialer)",
      "Company Portals & Ratings",
      "Design Approvals",
    ],
    highlight: true,
  },
  {
    key: "business",
    name: "Business",
    tagline: "For established multi-brand studios",
    monthly: 135,
    discounted: 47.25,
    features: [
      "Everything in Professional",
      "10 Team Seats",
      "Task Flow Automations",
      "Advanced Analytics in Every Module",
      "Staff Portals & Scheduling",
      "Custom Branding & White-Labeling",
      "Custom Domain Mapping",
      "Mass Email Outreach",
      "Unlimited QuoModes (brands)",
      "Remove \u201cPowered by EventQuo\u201d Branding",
    ],
  },
];

function useCountdown(target: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, target - now);
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return { days, hours, minutes, seconds, expired: diff === 0 };
}

const AbcPreferred = () => {
  const { days, hours, minutes, seconds, expired } = useCountdown(EXPIRY_UTC);
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState("");
  const plansRef = useRef<HTMLDivElement>(null);

  const scrollToPlans = () => plansRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const handleCheckout = async (plan: Plan["key"]) => {
    if (expired) {
      toast.error("This offer has expired.");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      toast.error("Please enter the email you'll use for EventQuo first.");
      document.getElementById("abc-email-input")?.scrollIntoView({ behavior: "smooth", block: "center" });
      (document.getElementById("abc-email-input") as HTMLInputElement | null)?.focus();
      return;
    }
    setLoadingPlan(plan);
    try {
      const encoded = encodeURIComponent(cleanEmail);
      const { data, error } = await supabase.functions.invoke("abc-webinar-checkout", {
        body: {
          plan,
          email: cleanEmail,
          success_url: `${CHECKOUT_URL}/auth?abc=1&email=${encoded}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${window.location.origin}/abc-preferred?cancelled=1`,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (!data?.url) throw new Error("Could not start checkout.");
      window.location.href = data.url;
    } catch (e: any) {
      toast.error(e.message || "Something went wrong. Please try again.");
      setLoadingPlan(null);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(PROMO_CODE);
      setCopied(true);
      toast.success("Promo code copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy — long-press to copy manually");
    }
  };

  const timeBoxes = useMemo(
    () => [
      { label: "Days", value: days },
      { label: "Hours", value: hours },
      { label: "Minutes", value: minutes },
      { label: "Seconds", value: seconds },
    ],
    [days, hours, minutes, seconds],
  );

  return (
    <div className="abc-theme min-h-screen">
      <Helmet>
        <title>EventQuo × ABC — 65% Off the CRM for Wedding Planners</title>
        <meta
          name="description"
          content="EventQuo is the official preferred CRM of the Association of Bridal Consultants. Members get 65% off their first 4 months. Limited-time offer."
        />
        <link rel="canonical" href="https://app.eventquo.com/abc-preferred" />
        <meta property="og:title" content="EventQuo × ABC — 65% Off for Wedding Planners" />
        <meta property="og:description" content="The official preferred CRM of the Association of Bridal Consultants. 65% off your first 4 months." />
        <meta property="og:url" content="https://app.eventquo.com/abc-preferred" />
        <meta property="og:type" content="website" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500;1,600;1,700&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </Helmet>

      {/* Sticky header */}
      <header className="abc-header sticky top-0 z-50">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <img src={eqLogo.url} alt="EventQuo" className="h-8 w-auto" />
            <span className="hidden text-white/30 sm:inline">×</span>
            <img src={abcLogo.url} alt="Association of Bridal Consultants" className="hidden h-9 w-auto sm:block abc-logo-invert" />
          </div>
          {!expired && (
            <div className="hidden md:flex items-center gap-2 tabular-nums text-white">
              <span className="text-[10px] uppercase tracking-[0.18em] text-white/60 mr-1">Ends in</span>
              {timeBoxes.map((t, i) => (
                <span key={t.label} className="flex items-baseline">
                  <span className="abc-display text-lg font-semibold">{String(t.value).padStart(2, "0")}</span>
                  <span className="ml-1 text-[10px] uppercase tracking-widest text-white/60">{t.label[0]}</span>
                  {i < timeBoxes.length - 1 && <span className="mx-1.5 text-white/30">:</span>}
                </span>
              ))}
            </div>
          )}
          <button onClick={scrollToPlans} className="abc-btn-gold text-sm whitespace-nowrap">
            Claim Offer
          </button>
        </div>
      </header>

      {/* Hero */}
      <section className="abc-hero relative overflow-hidden">
        <div className="mx-auto max-w-5xl px-6 py-20 sm:py-28 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
          >
            <div className="mb-8 flex items-center justify-center gap-6 sm:gap-10">
              <img src={eqLogo.url} alt="EventQuo" className="h-10 sm:h-14 w-auto" />
              <span className="abc-display text-2xl sm:text-3xl text-white/40 italic">×</span>
              <img src={abcLogo.url} alt="Association of Bridal Consultants" className="h-16 sm:h-24 w-auto abc-logo-invert" />
            </div>
            <div className="abc-eyebrow mb-6 inline-flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5" />
              Official Preferred CRM Partner
            </div>
            <h1 className="abc-display abc-cream text-4xl sm:text-6xl leading-[1.05] tracking-tight">
              Big News: EventQuo is the Official Preferred CRM of the{" "}
              <span className="abc-gold italic">Association of Bridal Consultants</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-white/75">
              We know switching systems is hard, so we wanted to make it easy. Join the CRM built
              exclusively for wedding planners.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <div className="abc-offer-chip">
                Get <span className="abc-gold font-semibold">65% off</span> your first 4 months
              </div>
              <button
                onClick={scrollToPlans}
                disabled={expired}
                className="abc-btn-gold text-base disabled:opacity-60"
              >
                {expired ? "Offer Expired" : "Sign Up & Claim 65% Off"}
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Countdown */}
      <section className="abc-countdown">
        <div className="mx-auto max-w-5xl px-6 py-8 text-center">
          {expired ? (
            <p className="abc-display text-xl sm:text-2xl">
              This exclusive ABC partnership offer has now expired.
            </p>
          ) : (
            <>
              <p className="text-sm sm:text-base font-medium uppercase tracking-[0.2em]">
                Hurry — this exclusive ABC partnership offer expires and disappears forever in:
              </p>
              <div className="mt-4 grid grid-cols-4 gap-3 sm:gap-6 max-w-xl mx-auto">
                {timeBoxes.map((t) => (
                  <div key={t.label} className="abc-time-box">
                    <div className="abc-display text-3xl sm:text-5xl font-semibold tabular-nums">
                      {String(t.value).padStart(2, "0")}
                    </div>
                    <div className="mt-1 text-[10px] sm:text-xs uppercase tracking-widest opacity-80">
                      {t.label}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Promo code */}
      <section className="bg-[color:var(--abc-cream)]">
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <p className="abc-navy text-sm uppercase tracking-[0.2em] mb-4">
            Use this exact promo code at checkout
          </p>
          <button
            onClick={copyCode}
            className="abc-coupon group mx-auto"
            aria-label="Copy promo code"
          >
            <span className="abc-display abc-navy text-3xl sm:text-4xl tracking-[0.3em]">
              {PROMO_CODE}
            </span>
            <span className="abc-navy/70 ml-4 inline-flex items-center gap-1 text-sm font-medium">
              {copied ? <><Check className="h-4 w-4" /> Copied</> : <><Copy className="h-4 w-4" /> Copy</>}
            </span>
          </button>
          <p className="mt-3 text-xs abc-navy/60">
            (Discount is applied automatically when you check out below — the code is your record of the offer.)
          </p>
        </div>
      </section>

      {/* Value prop */}
      <section className="abc-navy-bg">
        <div className="mx-auto max-w-4xl px-6 py-20 text-center">
          <h2 className="abc-display abc-cream text-3xl sm:text-5xl leading-tight">
            Stop wrestling with software.{" "}
            <span className="abc-gold italic">Start designing unforgettable weddings.</span>
          </h2>
          <ul className="mt-10 grid gap-6 sm:grid-cols-3 text-left">
            {[
              "Seamlessly manage all your clients, companies, and timelines in one place.",
              "Transition your existing data easily with our dedicated onboarding tools.",
              "Trusted and preferred by the Association of Bridal Consultants.",
            ].map((line, i) => (
              <li key={i} className="abc-value-card">
                <span className="abc-gold abc-display text-2xl">0{i + 1}</span>
                <p className="mt-2 text-sm text-white/85 leading-relaxed">{line}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Plans */}
      <section ref={plansRef} className="bg-[color:var(--abc-cream)]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="abc-display abc-navy text-3xl sm:text-5xl leading-tight">
              Choose your plan
            </h2>
            <p className="mt-3 abc-navy/70">
              Every plan is <span className="font-semibold">65% off for your first 4 months</span>, then 30% off for
              life as long as you remain an ABC member.
            </p>
          </div>
          <div className="mx-auto mt-10 max-w-md">
            <label htmlFor="abc-email-input" className="block text-center text-xs uppercase tracking-[0.2em] abc-navy/70 mb-2">
              Your email (must match your EventQuo account)
            </label>
            <input
              id="abc-email-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@yourbusiness.com"
              className="w-full rounded-md border border-[color:var(--abc-navy)]/25 bg-white px-4 py-3 text-base abc-navy placeholder:abc-navy/40 focus:outline-none focus:ring-2 focus:ring-[color:var(--abc-gold)]"
            />
            <p className="mt-2 text-center text-xs abc-navy/60">
              This is the email your subscription and login will be tied to. Please use the same one for checkout and your account.
            </p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {PLANS.map((p) => (
              <div key={p.key} className={`abc-plan-card ${p.highlight ? "abc-plan-highlight" : ""}`}>
                {p.highlight && (
                  <div className="abc-plan-badge">Most Popular</div>
                )}
                <h3 className="abc-display abc-navy text-2xl">{p.name}</h3>
                <p className="abc-navy/60 text-sm mt-1">{p.tagline}</p>
                <div className="mt-6 flex items-baseline gap-2">
                  <span className="abc-display abc-navy text-5xl font-semibold">
                    ${p.discounted.toFixed(2)}
                  </span>
                  <span className="abc-navy/60 text-sm">/mo</span>
                </div>
                <div className="mt-1 text-xs abc-navy/50">
                  <s>${p.monthly}/mo</s> for 4 months, then ${(p.monthly * 0.7).toFixed(2)}/mo forever
                </div>
                <button
                  onClick={() => handleCheckout(p.key)}
                  disabled={loadingPlan === p.key || expired}
                  className={`mt-6 w-full ${p.highlight ? "abc-btn-gold" : "abc-btn-navy"} disabled:opacity-60`}
                >
                  {loadingPlan === p.key ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Redirecting…
                    </span>
                  ) : expired ? (
                    "Offer Expired"
                  ) : (
                    `Claim 65% Off — ${p.name}`
                  )}
                </button>
                <ul className="mt-6 space-y-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm abc-navy/80">
                      <Check className="h-4 w-4 abc-gold mt-0.5 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-xs abc-navy/60">
            You'll create your EventQuo account after payment.
          </p>
        </div>
      </section>

      {/* Final CTA */}
      <section className="abc-navy-bg">
        <div className="mx-auto max-w-3xl px-6 py-20 text-center">
          <h2 className="abc-display abc-cream text-3xl sm:text-5xl leading-tight">
            Ready for your easiest transition yet?
          </h2>
          <p className="mt-4 text-white/75">
            Don't miss out. This 65% off deal will never be offered again once the timer hits zero.
          </p>
          <button
            onClick={scrollToPlans}
            disabled={expired}
            className="abc-btn-gold mt-8 text-base disabled:opacity-60"
          >
            {expired ? "Offer Expired" : "Sign Up Now"}
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="abc-footer">
        <div className="mx-auto max-w-6xl px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/60">
          <p>© 2026 EventQuo. All rights reserved.</p>
          <p>Offer valid for new subscribers only. Expires Sunday July 19 at 11:59 PM EST.</p>
        </div>
      </footer>
    </div>
  );
};

export default AbcPreferred;
