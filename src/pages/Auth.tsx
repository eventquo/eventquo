import { useState, useEffect, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";

import { useAuth } from "@/hooks/useAuth";
import { Navigate, Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Loader2, Lock, Eye, EyeOff, Check, X, Quote } from "lucide-react";
import { logFormAttempt } from "@/lib/logFormAttempt";
import kelseyImg from "@/assets/testimonial-kelsey.webp";
import logoDark from "@/assets/logo-dark-long.png";
import logoWhite from "@/assets/logo-eventquo-white.png";

const PASSWORD_RULES = [
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
  { label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
];

const Auth = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Default to signup; only switch to login if explicitly requested via ?tab=login
  const [mode, setMode] = useState<"login" | "signup">(searchParams.get("tab") === "login" ? "login" : "signup");
  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const abcFlow = searchParams.get("abc") === "1";
  useEffect(() => {
    // When arriving from ABC checkout, force signup mode with the paid email
    if (abcFlow) {
      setMode("signup");
      const e = searchParams.get("email");
      if (e) setEmail(e);
    }
  }, [abcFlow, searchParams]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [selectedPackage, setSelectedPackage] = useState<"package_one" | "package_two" | "package_three">("package_two");
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  // phone removed from trial signup
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loginMethod, setLoginMethod] = useState<"password" | "magic">("password");
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const passwordValid = useMemo(() => PASSWORD_RULES.every((r) => r.test(password)), [password]);
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;
  const showConfirmField = mode === "signup" && passwordValid;

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSubmitting(false);
    if (error) setError(error.message);
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin + "/dashboard" },
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      logFormAttempt({ form_name: "Magic Link Login", form_data: { email: email.trim() }, status: "error", error_message: error.message });
    } else {
      setSent(true);
      logFormAttempt({ form_name: "Magic Link Login", form_data: { email: email.trim() }, status: "success" });
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + "/reset-password",
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
    } else {
      setForgotSent(true);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!passwordValid) {
      setError("Password does not meet the requirements.");
      return;
    }
    if (!passwordsMatch) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    // Detect country for pricing (CA vs USD)
    const country = (typeof navigator !== "undefined" && navigator.language && navigator.language.toUpperCase().endsWith("-CA")) ? "CA" : "US";
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin + "/signup-confirm?confirmed=true",
        data: {
          org_name: orgName.trim() || undefined,
          selected_package: selectedPackage,
          selected_interval: billingInterval,
          selected_country: country,
        },
      },
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      logFormAttempt({ form_name: "Paid Signup", form_data: { email: email.trim(), org_name: orgName.trim(), package: selectedPackage, interval: billingInterval }, status: "error", error_message: error.message });
    } else {
      logFormAttempt({ form_name: "Paid Signup", form_data: { email: email.trim(), org_name: orgName.trim(), package: selectedPackage, interval: billingInterval }, status: "success" });
      navigate("/signup-confirm");
    }
  };

  const handleLoginSubmit = loginMethod === "password" ? handlePasswordLogin : handleMagicLink;

  const inputClass = "w-full px-4 py-3 border border-border rounded-md font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-action bg-background text-foreground";

  return (
    <>
      <Helmet>
        <title>{mode === "login" ? "Sign In" : "Start Your Free Trial"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <main className="min-h-screen bg-background light grid grid-cols-1 lg:grid-cols-2">
        {/* LEFT — Social proof (renders BELOW form on mobile via order-2) */}
        <aside
          className="order-2 lg:order-1 relative overflow-hidden flex items-center justify-center p-8 sm:p-12 lg:p-16"
          style={{ background: "var(--gradient-testimonial), linear-gradient(135deg, hsl(var(--vibrant-1)) 0%, hsl(var(--vibrant-2)) 100%)" }}
        >
          <div className="absolute inset-0 pointer-events-none" aria-hidden>
            <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[hsl(var(--vibrant-4)/0.55)] blur-3xl" />
            <div className="absolute top-1/3 -right-20 w-[26rem] h-[26rem] rounded-full bg-[hsl(var(--vibrant-3)/0.45)] blur-3xl" />
            <div className="absolute -bottom-32 left-1/4 w-[28rem] h-[28rem] rounded-full bg-[hsl(var(--vibrant-2)/0.55)] blur-3xl" />
          </div>

          <div className="relative max-w-lg w-full text-white">
            <Link to="/" className="inline-flex items-center mb-12 hover:opacity-80 transition-opacity">
              <img src={logoWhite} alt="EventQuo" className="h-8" />
            </Link>

            <Quote className="w-10 h-10 text-white/80 mb-6" aria-hidden />

            <blockquote className="font-serif text-xl sm:text-2xl leading-relaxed text-white mb-8 drop-shadow-sm">
              "I almost didn't try this. I was convinced it was just another CRM… I was <em className="not-italic bg-gradient-to-r from-[hsl(var(--vibrant-3))] to-[hsl(var(--vibrant-2))] bg-clip-text text-transparent font-semibold">very wrong</em>. EventQuo is hands down the easiest CRM I have ever used — and somehow the most intuitive too. It has honestly helped me feel more in control of my business, my time, and my sanity 🤪"
            </blockquote>

            <div className="flex items-center gap-4">
              <img
                src={kelseyImg}
                alt="Kelsey Wilson, owner of Captured by Kelsey"
                width={64}
                height={64}
                loading="lazy"
                className="w-16 h-16 rounded-full object-cover ring-2 ring-white/80 shadow-lg"
              />
              <div>
                <div className="font-serif text-base font-semibold text-white">Kelsey Wilson</div>
                <div className="font-sans text-xs text-white/75 tracking-wide uppercase">Captured by Kelsey · Verified User</div>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-white/20 grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="font-serif text-2xl text-white">30min</div>
                <div className="font-sans text-[10px] uppercase tracking-wider text-white/70 mt-1">Demo to set up</div>
              </div>
              <div>
                <div className="font-serif text-2xl text-white">All‑in‑1</div>
                <div className="font-sans text-[10px] uppercase tracking-wider text-white/70 mt-1">No add‑ons</div>
              </div>
              <div>
                <div className="font-serif text-2xl text-white">100%</div>
                <div className="font-sans text-[10px] uppercase tracking-wider text-white/70 mt-1">Less chaos</div>
              </div>
            </div>
          </div>
        </aside>

        {/* RIGHT — Form */}
        <section className="order-1 lg:order-2 flex items-center justify-center p-6 sm:p-10 lg:p-16 bg-background">
          <motion.div
            className="w-full max-w-md"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            {/* Mobile-only logo (since left column moves below on mobile) */}
            <Link to="/" className="lg:hidden inline-flex items-center mb-8 hover:opacity-80 transition-opacity">
              <img src={logoDark} alt="EventQuo" className="h-7" />
            </Link>

            {sent ? (
              <div className="text-center">
                <Mail className="w-12 h-12 text-action mx-auto mb-4" />
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2">Check Your Email</h1>
                <p className="text-muted-foreground font-sans text-sm">
                  We've sent a sign-in link to <strong>{email}</strong>. Click the link to sign in.
                </p>
                <p className="text-muted-foreground font-sans text-xs mt-3 bg-muted p-3 rounded-md">
                  ⚠️ Can't find it? Check your <strong>Junk</strong> or <strong>Spam</strong> folder.
                </p>
                {error && <p className="text-destructive text-sm font-sans mt-2">{error}</p>}
              </div>
            ) : forgotMode ? (
              <div>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">Reset Password</h1>
                {forgotSent ? (
                  <div className="text-center">
                    <Mail className="w-12 h-12 text-action mx-auto mb-4 mt-4" />
                    <p className="text-muted-foreground font-sans text-sm">
                      We've sent a password reset link to <strong>{email}</strong>.
                    </p>
                    <button
                      onClick={() => { setForgotMode(false); setForgotSent(false); }}
                      className="mt-6 text-sm font-sans text-action hover:underline"
                    >
                      ← Back to Sign In
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                      Enter your email and we'll send you a link to reset your password.
                    </p>
                    <form onSubmit={handleForgotPassword} className="space-y-4">
                      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required className={inputClass} />
                      {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3 bg-action text-action-foreground font-sans font-semibold text-sm rounded-md hover:bg-action-hover transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        Send Reset Link
                      </button>
                    </form>
                    <button
                      onClick={() => { setForgotMode(false); setError(""); }}
                      className="mt-4 text-sm font-sans text-action hover:underline w-full text-center block"
                    >
                      ← Back to Sign In
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <h1 className="text-3xl sm:text-4xl font-serif font-semibold text-foreground mb-3 leading-tight">
                  {mode === "signup"
                    ? "Pick your plan and start today."
                    : "Welcome back."}
                </h1>
                <p className="text-muted-foreground font-sans text-base mb-8 leading-relaxed">
                  {mode === "signup"
                    ? "Choose a plan, create your account, and you'll be building your first itinerary in 60 seconds. Cancel anytime."
                    : "Sign in to pick up right where you left off."}
                </p>


                <form onSubmit={mode === "login" ? handleLoginSubmit : handleSignup} className="space-y-4">
                  {mode === "signup" && (
                    <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Company / Organization name" required className={inputClass} />
                  )}
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required className={inputClass} />

                  {(mode === "signup" || (mode === "login" && loginMethod === "password")) && (
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === "signup" ? "Create a password" : "Password"}
                        required
                        className={`${inputClass} pl-10 pr-10`}
                      />
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1}>
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  {mode === "signup" && password.length > 0 && (
                    <div className="bg-muted rounded-md p-3 space-y-1">
                      {PASSWORD_RULES.map((rule) => {
                        const passes = rule.test(password);
                        return (
                          <div key={rule.label} className="flex items-center gap-2 text-xs font-sans">
                            {passes ? <Check className="w-3.5 h-3.5 text-green-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-destructive shrink-0" />}
                            <span className={passes ? "text-green-700" : "text-muted-foreground"}>{rule.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {showConfirmField && (
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-type your password"
                        required
                        className={`${inputClass} pl-10 pr-10`}
                      />
                      <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" tabIndex={-1}>
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  {showConfirmField && confirmPassword.length > 0 && (
                    <div className="flex items-center gap-2 text-xs font-sans px-1">
                      {passwordsMatch ? (
                        <><Check className="w-3.5 h-3.5 text-green-600" /><span className="text-green-700">Passwords match</span></>
                      ) : (
                        <><X className="w-3.5 h-3.5 text-destructive" /><span className="text-destructive">Passwords do not match</span></>
                      )}
                    </div>
                  )}

                  {mode === "signup" && (() => {
                    const plans = [
                      { id: "package_one" as const, name: "Starter", monthly: 29, yearly: 290, blurb: "Just getting started" },
                      { id: "package_two" as const, name: "Professional", monthly: 49, yearly: 490, blurb: "Most popular", highlight: true },
                      { id: "package_three" as const, name: "Business", monthly: 135, yearly: 1350, blurb: "Multi-brand studios" },
                    ];
                    return (
                      <div className="pt-2 space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-sans font-semibold uppercase tracking-wider text-muted-foreground">Choose your plan</label>
                          <div className="inline-flex rounded-full bg-muted p-0.5 text-[11px] font-sans">
                            <button type="button" onClick={() => setBillingInterval("monthly")} className={`px-2.5 py-1 rounded-full transition ${billingInterval === "monthly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>Monthly</button>
                            <button type="button" onClick={() => setBillingInterval("yearly")} className={`px-2.5 py-1 rounded-full transition ${billingInterval === "yearly" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>Yearly <span className="text-green-600 font-semibold">-17%</span></button>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {plans.map((p) => {
                            const active = selectedPackage === p.id;
                            const price = billingInterval === "monthly" ? p.monthly : p.yearly;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => setSelectedPackage(p.id)}
                                className={`relative text-left rounded-lg border-2 p-3 transition-all ${active ? "border-action bg-action/5 shadow-md" : "border-border hover:border-action/50 bg-background"}`}
                              >
                                {p.highlight && !active && (
                                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-gradient-to-r from-[hsl(var(--vibrant-1))] to-[hsl(var(--vibrant-2))] text-white text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full">Popular</span>
                                )}
                                <div className="font-serif text-sm font-semibold text-foreground">{p.name}</div>
                                <div className="mt-1 flex items-baseline gap-0.5">
                                  <span className="text-lg font-semibold text-foreground">${price}</span>
                                  <span className="text-[10px] text-muted-foreground">/{billingInterval === "monthly" ? "mo" : "yr"}</span>
                                </div>
                                <div className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{p.blurb}</div>
                                {active && (
                                  <div className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-action flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5 text-action-foreground" />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {error && <p className="text-destructive text-sm font-sans">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting || (mode === "signup" && (!passwordValid || !passwordsMatch))}
                    className="w-full py-3.5 text-action-foreground font-sans font-semibold text-sm rounded-md transition-all duration-200 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-[hsl(var(--vibrant-1)/0.35)] hover:shadow-xl hover:shadow-[hsl(var(--vibrant-2)/0.45)] hover:-translate-y-0.5 bg-gradient-to-r from-[hsl(var(--vibrant-1))] via-[hsl(var(--action))] to-[hsl(var(--vibrant-2))]"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === "login"
                      ? loginMethod === "password" ? "Sign In" : "Send Sign-In Link"
                      : "Continue to Payment"}
                  </button>

                  {mode === "signup" ? (
                    <>
                      <p className="text-center text-xs font-sans text-muted-foreground">
                        After confirming your email, you'll be sent to secure checkout to complete signup. Cancel anytime from Billing.
                      </p>
                      <p className="text-center text-[11px] font-sans text-muted-foreground/80 leading-relaxed pt-1">
                        By signing up, you agree to our{" "}
                        <Link to="/terms-and-conditions" target="_blank" className="underline hover:text-foreground">Terms of Service</Link>{" "}and{" "}
                        <Link to="/privacy-policy" target="_blank" className="underline hover:text-foreground">Privacy Policy</Link>.
                      </p>
                    </>
                  ) : null}
                </form>

                {mode === "login" && (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    {loginMethod === "password" && (
                      <button onClick={() => { setForgotMode(true); setError(""); }} className="text-xs font-sans text-muted-foreground hover:text-foreground hover:underline">
                        Forgot your password?
                      </button>
                    )}
                    <button
                      onClick={() => { setLoginMethod(loginMethod === "password" ? "magic" : "password"); setError(""); setPassword(""); }}
                      className="text-xs font-sans text-muted-foreground hover:text-foreground flex items-center gap-1.5"
                    >
                      {loginMethod === "password" ? (<><Mail className="w-3.5 h-3.5" /> Use Magic Link instead</>) : (<><Lock className="w-3.5 h-3.5" /> Use Password instead</>)}
                    </button>
                  </div>
                )}

                <div className="mt-8 text-center">
                  <p className="text-sm font-sans text-muted-foreground">
                    {mode === "signup" ? "Already have an account? " : "Don't have an account? "}
                    <button
                      onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setPassword(""); setConfirmPassword(""); }}
                      className="text-foreground font-semibold hover:underline"
                    >
                      {mode === "signup" ? "Sign In" : "Start free trial"}
                    </button>
                  </p>
                </div>
              </>
            )}
          </motion.div>
        </section>
      </main>
    </>
  );
};

export default Auth;
