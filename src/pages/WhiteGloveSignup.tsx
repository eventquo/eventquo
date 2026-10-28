import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Check, X, Eye, EyeOff, Loader2, Sparkles, Upload, Users, CalendarCheck, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { logFormAttempt } from "@/lib/logFormAttempt";
import { cn } from "@/lib/utils";
import logoDark from "@/assets/logo-dark-long.png";

const PASSWORD_RULES = [
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
  { label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
];

const PLANS = [
  { key: "package_one", name: "Starter", price: 29, blurb: "Up to 3 projects, 1 seat" },
  { key: "package_two", name: "Professional", price: 49, blurb: "Unlimited projects, 3 seats", popular: true },
  { key: "package_three", name: "Business", price: 135, blurb: "10 seats, automations, unlimited QuoModes" },
] as const;

const PERKS = [
  { icon: Users, text: "Your contacts & clients moved in for you" },
  { icon: CalendarCheck, text: "Events & projects rebuilt in EventQuo" },
  { icon: Package, text: "Packages & pricing set up" },
  { icon: Upload, text: "From HoneyBook, Dubsado, Aisle Planner, spreadsheets & more" },
];

const WhiteGloveSignup = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [plan, setPlan] = useState<(typeof PLANS)[number]["key"]>("package_two");
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const passwordValid = useMemo(() => PASSWORD_RULES.every((r) => r.test(password)), [password]);
  if (!loading && user) return <Navigate to="/admin/white-glove-onboarding" replace />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!passwordValid) return setError("Password does not meet the requirements.");
    if (password !== confirm) return setError("Passwords do not match.");
    setSubmitting(true);
    const country = navigator.language?.toUpperCase().endsWith("-CA") ? "CA" : "US";
    const form = { email: email.trim(), org_name: orgName.trim(), phone: phone.trim(), package: plan, interval };
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin + "/signup-confirm?confirmed=true&type=white_glove",
        data: {
          org_name: orgName.trim() || undefined,
          phone: phone.trim() || undefined,
          selected_package: plan,
          selected_interval: interval,
          selected_country: country,
          white_glove_signup: true,
        },
      },
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      logFormAttempt({ form_name: "White Glove Signup", form_data: form, status: "error", error_message: error.message });
      return;
    }
    logFormAttempt({ form_name: "White Glove Signup", form_data: form, status: "success" });
    navigate(`/signup-confirm?type=white_glove&email=${encodeURIComponent(email.trim())}`);
  };

  const inputClass = "w-full px-4 py-3 border border-border rounded-md font-sans text-base focus:outline-none focus:ring-2 focus:ring-action/40 bg-card text-foreground";

  return (
    <>
      <Helmet>
        <title>Free White Glove Onboarding ($999 Value) | EventQuo</title>
        <meta name="description" content="Sign up for EventQuo and we'll move your old CRM and spreadsheets in for you — free White Glove Onboarding, a $999 value." />
      </Helmet>
      <main className="auth-theme min-h-screen bg-background text-foreground px-4 py-10 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <Link to="/" className="inline-flex mb-10" aria-label="EventQuo home">
            <a href="https://eventquo.com" target="_blank" rel="noopener noreferrer"><img src={logoDark} alt="EventQuo" className="h-8 sm:h-9 w-auto" /></a>
          </Link>
          <div className="grid gap-10 lg:grid-cols-2 lg:items-start">
            <section className="lg:pt-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-accent bg-card px-3 py-1 text-xs font-semibold uppercase tracking-widest text-action">
                <Sparkles className="w-3.5 h-3.5" /> Included free — a $999 value
              </span>
              <h1 className="mt-5 text-4xl sm:text-5xl font-serif font-medium leading-tight">Free White Glove Onboarding</h1>
              <p className="mt-4 text-lg text-muted-foreground font-sans max-w-lg">
                Pick your plan and we'll do the heavy lifting. Send us your old CRM exports or spreadsheets and our team moves everything into EventQuo for you.
              </p>
              <ul className="mt-8 space-y-4">
                {PERKS.map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3 font-sans">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card border border-accent"><Icon className="w-4 h-4 text-action" /></span>
                    {text}
                  </li>
                ))}
              </ul>
              <p className="mt-8 text-sm text-muted-foreground font-sans">No free trial on this offer — your plan starts today, and onboarding starts the moment you sign in.</p>
            </section>

            <section className="auth-panel rounded-xl border border-accent bg-card p-6 sm:p-8">
              <h2 className="text-2xl font-serif font-medium mb-1">1. Choose your plan</h2>
              <div className="flex gap-2 my-4">
                {(["monthly", "yearly"] as const).map((o) => (
                  <button key={o} type="button" onClick={() => setInterval(o)}
                    className={cn("rounded-full border px-4 py-1.5 text-sm font-medium capitalize", interval === o ? "bg-primary text-primary-foreground border-primary" : "border-border")}>
                    {o}
                  </button>
                ))}
              </div>
              <div className="space-y-2 mb-8">
                {PLANS.map((p) => (
                  <button key={p.key} type="button" onClick={() => setPlan(p.key)}
                    className={cn("w-full text-left rounded-lg border p-4 flex items-center justify-between gap-3 transition-colors",
                      plan === p.key ? "border-action ring-2 ring-action/30" : "border-border")}>
                    <div>
                      <div className="flex items-center gap-2 font-semibold">{p.name}
                        {"popular" in p && p.popular && <span className="rounded-full bg-accent text-[10px] px-2 py-0.5">MOST POPULAR</span>}
                      </div>
                      <p className="text-xs text-muted-foreground">{p.blurb}</p>
                    </div>
                    <span className="text-sm whitespace-nowrap">${p.price}<span className="text-muted-foreground text-xs">/mo{interval === "yearly" ? " billed yearly" : ""}</span></span>
                  </button>
                ))}
              </div>

              <h2 className="text-2xl font-serif font-medium mb-4">2. Create your account</h2>
              <form onSubmit={submit} className="space-y-3">
                <input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Business name" required className={inputClass} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required className={inputClass} />
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" required className={inputClass} />
                <div className="relative">
                  <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" required className={inputClass} />
                  <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label="Toggle password visibility">
                    {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {password && (
                  <ul className="grid grid-cols-2 gap-1 text-xs font-sans">
                    {PASSWORD_RULES.map((r) => {
                      const ok = r.test(password);
                      return <li key={r.label} className={cn("flex items-center gap-1", ok ? "text-action" : "text-muted-foreground")}>{ok ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}{r.label}</li>;
                    })}
                  </ul>
                )}
                {passwordValid && (
                  <input type={show ? "text" : "password"} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm password" required className={inputClass} />
                )}
                {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                <Button variant="auth" type="submit" disabled={submitting} className="w-full h-12">
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Claim my free White Glove Onboarding
                </Button>
                <p className="text-xs text-center text-muted-foreground font-sans">
                  Already have an account? <Link to="/auth?tab=login" className="text-action underline">Sign in</Link>
                </p>
              </form>
            </section>
          </div>
        </div>
      </main>
    </>
  );
};

export default WhiteGloveSignup;
