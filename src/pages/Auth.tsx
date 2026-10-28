import { useState, useEffect, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

import { useAuth } from "@/hooks/useAuth";
import { Navigate, Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Loader2, Lock, Eye, EyeOff, Check, X, Quote } from "lucide-react";
import { logFormAttempt } from "@/lib/logFormAttempt";
import kelseyImg from "@/assets/testimonial-kelsey.webp";
import logoDark from "@/assets/logo-dark-long.png";

const PASSWORD_RULES = [
  { label: "One uppercase letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "One lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "One number", test: (p: string) => /[0-9]/.test(p) },
  { label: "One special character", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
];

const Auth = () => {
  const { user, loading } = useAuth();
  const reduceMotion = useReducedMotion();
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
  const tabParam = searchParams.get("tab");
  useEffect(() => {
    // Keep the form in sync when the URL changes while already on /auth
    if (abcFlow) return;
    if (tabParam === "login") setMode("login");
    else if (tabParam === "signup") setMode("signup");
  }, [tabParam, abcFlow]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [selectedPackage, setSelectedPackage] = useState<"package_one" | "package_two" | "package_three">("package_two");
  const [billingInterval, setBillingInterval] = useState<"monthly" | "yearly">("monthly");
  const [phone, setPhone] = useState("");
  const [promoCode, setPromoCode] = useState((searchParams.get("promo") ?? "").toUpperCase());
  const [promoState, setPromoState] = useState<{ status: "idle" | "checking" | "valid" | "invalid"; label?: string }>({ status: "idle" });

  // Live-check the promo code against Stripe as it is typed
  useEffect(() => {
    const code = promoCode.trim();
    if (mode !== "signup" || code.length < 3) {
      setPromoState({ status: "idle" });
      return;
    }
    setPromoState({ status: "checking" });
    const t = setTimeout(async () => {
      try {
        const { data } = await supabase.functions.invoke("validate-promo-code", { body: { code } });
        if (data?.valid) {
          const off = data.percent_off
            ? `${data.percent_off}% off`
            : data.amount_off
            ? `${(data.amount_off / 100).toFixed(2)} off`
            : "discount applied";
          setPromoState({ status: "valid", label: `${data.code} applied — ${off}` });
        } else {
          setPromoState({ status: "invalid" });
        }
      } catch {
        setPromoState({ status: "invalid" });
      }
    }, 500);
    return () => clearTimeout(t);
  }, [promoCode, mode]);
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
          phone: phone.trim() || undefined,
          selected_package: selectedPackage,
          selected_interval: billingInterval,
          selected_country: country,
          promo_code: promoState.status === "valid" ? promoCode.trim().toUpperCase() : undefined,
        },
      },
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      logFormAttempt({ form_name: "Paid Signup", form_data: { email: email.trim(), org_name: orgName.trim(), phone: phone.trim(), package: selectedPackage, interval: billingInterval }, status: "error", error_message: error.message });
    } else {
      logFormAttempt({ form_name: "Paid Signup", form_data: { email: email.trim(), org_name: orgName.trim(), phone: phone.trim(), package: selectedPackage, interval: billingInterval }, status: "success" });
      navigate(`/signup-confirm?email=${encodeURIComponent(email.trim())}`);
    }
  };

  const handleLoginSubmit = loginMethod === "password" ? handlePasswordLogin : handleMagicLink;

  const inputClass = "w-full px-4 py-3 border border-border rounded-md font-sans text-base focus:outline-none focus:ring-2 focus:ring-action/40 bg-card text-foreground";

  return (
    <>
      <Helmet>
        <title>{mode === "login" ? "Sign In" : "Start Your Free Trial"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <main className="auth-theme min-h-screen bg-background text-foreground px-4 py-10 sm:px-8 sm:py-12">
        <div className="mx-auto flex w-full max-w-md flex-col items-center">
          <Link to="/" className="inline-flex mb-8 hover:opacity-80 transition-opacity" aria-label="EventQuo home">
            <a href="https://eventquo.com" target="_blank" rel="noopener noreferrer"><img src={logoDark} alt="EventQuo" className="h-8 sm:h-9 w-auto" /></a>
          </Link>
        </div>
        <section className="mx-auto w-full max-w-lg">
          <motion.div
            className="auth-panel w-full rounded-xl border border-accent bg-card p-6 sm:p-10"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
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
                    <Button variant="ghost"
                      onClick={() => { setForgotMode(false); setForgotSent(false); }}
                      className="mt-6 text-sm font-sans text-action hover:underline"
                    >
                      ← Back to Sign In
                    </Button>
                  </div>
                ) : (
                  <>
                    <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                      Enter your email and we'll send you a link to reset your password.
                    </p>
                    <form onSubmit={handleForgotPassword} className="space-y-4">
                      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required className={inputClass} />
                      {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                      <Button variant="auth"
                        type="submit"
                        disabled={submitting}
                        className="w-full h-12"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        Send Reset Link
                      </Button>
                    </form>
                    <Button variant="ghost"
                      onClick={() => { setForgotMode(false); setError(""); }}
                      className="mt-4 text-sm font-sans text-action hover:underline w-full text-center block"
                    >
                      ← Back to Sign In
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <>
                <h1 className="text-3xl sm:text-4xl font-serif font-light text-foreground mb-3 leading-tight">
                  {mode === "signup"
                    ? <>Start your free <em className="text-action">trial.</em></>
                    : <>Welcome <em className="text-action">back.</em></>}
                </h1>
                <p className="text-muted-foreground font-sans text-base mb-8 leading-relaxed">
                  {mode === "signup"
                    ? "One place for your clients, events, and business."
                    : "Sign in to pick up right where you left off."}
                </p>


                <form onSubmit={mode === "login" ? handleLoginSubmit : handleSignup} className="space-y-4">
                  {mode === "signup" && (
                    <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Company / Organization name" required className={inputClass} />
                  )}
                  {mode === "signup" && (
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone number"
                      autoComplete="tel"
                      maxLength={25}
                      required
                      className={inputClass}
                    />
                  )}
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" required className={inputClass} />

                  {mode === "signup" && (
                    <div>
                      <input
                        type="text"
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                        placeholder="Promo code (optional)"
                        maxLength={60}
                        autoCapitalize="characters"
                        className={`${inputClass} tracking-wide`}
                      />
                      {promoState.status === "checking" && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-sans text-muted-foreground px-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking code…
                        </p>
                      )}
                      {promoState.status === "valid" && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-sans text-secondary px-1">
                          <Check className="w-3.5 h-3.5 text-secondary" /> {promoState.label}
                        </p>
                      )}
                      {promoState.status === "invalid" && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-sans text-destructive px-1">
                          <X className="w-3.5 h-3.5" /> That code isn't valid or has expired.
                        </p>
                      )}
                    </div>
                  )}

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
                      <Button variant="ghost" type="button" onClick={() => setShowPassword(!showPassword)} size="icon" aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </Button>
                    </div>
                  )}

                  {mode === "signup" && password.length > 0 && (
                    <div className="bg-muted rounded-md p-3 space-y-1">
                      {PASSWORD_RULES.map((rule) => {
                        const passes = rule.test(password);
                        return (
                          <div key={rule.label} className="flex items-center gap-2 text-xs font-sans">
                            {passes ? <Check className="w-3.5 h-3.5 text-secondary shrink-0" /> : <X className="w-3.5 h-3.5 text-destructive shrink-0" />}
                            <span className={passes ? "text-secondary" : "text-muted-foreground"}>{rule.label}</span>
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
                      <Button variant="ghost" type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} size="icon" aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </Button>
                    </div>
                  )}

                  {showConfirmField && confirmPassword.length > 0 && (
                    <div className="flex items-center gap-2 text-xs font-sans px-1">
                      {passwordsMatch ? (
                        <><Check className="w-3.5 h-3.5 text-secondary" /><span className="text-secondary">Passwords match</span></>
                      ) : (
                        <><X className="w-3.5 h-3.5 text-destructive" /><span className="text-destructive">Passwords do not match</span></>
                      )}
                    </div>
                  )}

                  {error && <p className="text-destructive text-sm font-sans">{error}</p>}

                  <Button variant="auth"
                    type="submit"
                    disabled={submitting || (mode === "signup" && (!passwordValid || !passwordsMatch))}
                    className="w-full h-12"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === "login"
                      ? loginMethod === "password" ? "Sign In" : "Send Sign-In Link"
                      : "Create Account"}
                  </Button>

                  {mode === "signup" ? (
                    <>
                      <p className="text-center text-xs font-sans text-muted-foreground">
                        {promoState.status === "valid"
                          ? "Your 14-day free trial starts today. Add your card right after setup to lock in this discount — nothing is charged for 14 days, and the code is held for you for 30 days."
                          : "No credit card required to start. Your 14-day free trial begins today — pick a plan any time during the trial and billing will start right away when you subscribe."}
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
                      <Button variant="ghost" onClick={() => { setForgotMode(true); setError(""); }} className="text-xs font-sans text-muted-foreground hover:text-foreground hover:underline">
                        Forgot your password?
                      </Button>
                    )}
                    <Button variant="ghost"
                      onClick={() => { setLoginMethod(loginMethod === "password" ? "magic" : "password"); setError(""); setPassword(""); }}
                      className="text-xs font-sans text-muted-foreground hover:text-foreground flex items-center gap-1.5"
                    >
                      {loginMethod === "password" ? (<><Mail className="w-3.5 h-3.5" /> Use Magic Link instead</>) : (<><Lock className="w-3.5 h-3.5" /> Use Password instead</>)}
                    </Button>
                  </div>
                )}

                <div className="mt-8 text-center">
                  <p className="text-sm font-sans text-muted-foreground">
                    {mode === "signup" ? "Already have an account? " : "Don't have an account? "}
                    <Button variant="ghost"
                      onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setPassword(""); setConfirmPassword(""); }}
                      className="h-auto p-0 text-action font-semibold hover:underline hover:bg-transparent"
                    >
                      {mode === "signup" ? "Sign In" : "Start free trial"}
                    </Button>
                  </p>
                </div>
              </>
            )}
          </motion.div>
        </section>
        <aside className="mx-auto mt-10 w-full max-w-lg text-center">
          <Quote className="mx-auto mb-3 h-5 w-5 text-action" aria-hidden />
          <blockquote className="font-serif text-sm leading-relaxed text-muted-foreground">
            “EventQuo is hands down the easiest CRM I have ever used — and somehow the most intuitive too.”
          </blockquote>
          <div className="mt-4 flex items-center justify-center gap-3">
            <img src={kelseyImg} alt="Kelsey Wilson" width={40} height={40} loading="lazy" className="h-10 w-10 rounded-full object-cover" />
            <div className="text-left">
              <p className="text-sm font-semibold">Kelsey Wilson</p>
              <p className="text-xs text-muted-foreground">Captured by Kelsey · Verified User</p>
            </div>
          </div>
        </aside>
      </main>
    </>
  );
};

export default Auth;
