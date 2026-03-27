import { useState, useEffect, useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";

import { useAuth } from "@/hooks/useAuth";
import { Navigate, Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Loader2, Lock, Eye, EyeOff, Check, X } from "lucide-react";
import { logFormAttempt } from "@/lib/logFormAttempt";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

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
  const [mode, setMode] = useState<"login" | "signup">(searchParams.get("tab") === "signup" ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [phone, setPhone] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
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
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: window.location.origin + "/signup-confirm?type=trial&confirmed=true",
        data: {
          org_name: orgName.trim() || undefined,
          phone: phone.trim() || undefined,
        },
      },
    });
    setSubmitting(false);
    if (error) {
      setError(error.message);
      logFormAttempt({ form_name: "Free Trial Signup", form_data: { email: email.trim(), org_name: orgName.trim() }, status: "error", error_message: error.message });
    } else {
      logFormAttempt({ form_name: "Free Trial Signup", form_data: { email: email.trim(), org_name: orgName.trim() }, status: "success" });
      navigate("/signup-confirm?type=trial");
    }
  };

  const handleLoginSubmit = loginMethod === "password" ? handlePasswordLogin : handleMagicLink;

  const inputClass = "w-full px-4 py-3 border border-border rounded-sm font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground";

  return (
    <>
      <Helmet>
        <title>{mode === "login" ? "Sign In" : "Start Free Trial"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />
      <main className="pt-28 pb-24 min-h-screen bg-cream light">
        <div className="container mx-auto px-6 max-w-md">
          <motion.div
            className="bg-background border border-border rounded-xl p-8 shadow-sm"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {sent ? (
              <div className="text-center">
                <Mail className="w-12 h-12 text-accent mx-auto mb-4" />
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2">Check Your Email</h1>
                <p className="text-muted-foreground font-sans text-sm">
                  We've sent a sign-in link to <strong>{email}</strong>. Click the link to sign in.
                </p>
                <p className="text-muted-foreground font-sans text-xs mt-3 bg-muted p-3 rounded-sm">
                  ⚠️ Can't find it? Check your <strong>Junk</strong> or <strong>Spam</strong> folder.
                </p>
                <button
                  onClick={async () => {
                    setSubmitting(true);
                    setError("");
                    const { error } = await supabase.auth.signInWithOtp({
                      email: email.trim(),
                      options: { emailRedirectTo: window.location.origin + "/dashboard" },
                    });
                    if (error) setError(error.message);
                    setSubmitting(false);
                  }}
                  disabled={submitting}
                  className="mt-4 text-sm font-sans text-accent hover:underline inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Didn't receive the link? Click here to resend →
                </button>
                {error && <p className="text-destructive text-sm font-sans mt-2">{error}</p>}
              </div>
            ) : forgotMode ? (
              <div>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">Reset Password</h1>
                {forgotSent ? (
                  <div className="text-center">
                    <Mail className="w-12 h-12 text-accent mx-auto mb-4 mt-4" />
                    <p className="text-muted-foreground font-sans text-sm">
                      We've sent a password reset link to <strong>{email}</strong>.
                    </p>
                    <p className="text-muted-foreground font-sans text-xs mt-3 bg-muted p-3 rounded-sm">
                      ⚠️ Can't find it? Check your <strong>Junk</strong> or <strong>Spam</strong> folder.
                    </p>
                    <button
                      onClick={() => { setForgotMode(false); setForgotSent(false); }}
                      className="mt-6 text-sm font-sans text-accent hover:underline"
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
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="your@email.com"
                        required
                        className={inputClass}
                      />
                      {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3 bg-[#131919] text-[#e2dad4] font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                        Send Reset Link
                      </button>
                    </form>
                    <button
                      onClick={() => { setForgotMode(false); setError(""); }}
                      className="mt-4 text-sm font-sans text-accent hover:underline w-full text-center block"
                    >
                      ← Back to Sign In
                    </button>
                  </>
                )}
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">
                  {mode === "login" ? "Welcome Back" : "Start Your Free Trial"}
                </h1>
                <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                  {mode === "login"
                    ? loginMethod === "password"
                      ? "Sign in with your email and password."
                      : "Enter your email and we'll send you a link to sign in."
                    : "14 days free. No credit card required."}
                </p>

                <form onSubmit={mode === "login" ? (forgotMode ? handleForgotPassword : handleLoginSubmit) : handleSignup} className="space-y-4">
                  {mode === "signup" && (
                    <input
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Company / Organization name"
                      required
                      className={inputClass}
                    />
                  )}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    required
                    className={inputClass}
                  />

                  {/* Password field for signup or password login */}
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
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  {/* Password requirements for signup */}
                  {mode === "signup" && password.length > 0 && (
                    <div className="bg-muted rounded-sm p-3 space-y-1">
                      {PASSWORD_RULES.map((rule) => {
                        const passes = rule.test(password);
                        return (
                          <div key={rule.label} className="flex items-center gap-2 text-xs font-sans">
                            {passes ? (
                              <Check className="w-3.5 h-3.5 text-green-600 shrink-0" />
                            ) : (
                              <X className="w-3.5 h-3.5 text-destructive shrink-0" />
                            )}
                            <span className={passes ? "text-green-700" : "text-muted-foreground"}>
                              {rule.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Confirm password field — appears after all rules pass */}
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
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}

                  {/* Password match indicator */}
                  {showConfirmField && confirmPassword.length > 0 && (
                    <div className="flex items-center gap-2 text-xs font-sans px-1">
                      {passwordsMatch ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-green-600" />
                          <span className="text-green-700">Passwords match</span>
                        </>
                      ) : (
                        <>
                          <X className="w-3.5 h-3.5 text-destructive" />
                          <span className="text-destructive">Passwords do not match</span>
                        </>
                      )}
                    </div>
                  )}

                  {mode === "signup" && (
                    <>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone number"
                        required
                        className={inputClass}
                      />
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
                    </>
                  )}

                  {error && <p className="text-destructive text-sm font-sans">{error}</p>}

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      (mode === "signup" && (!acceptedTerms || !passwordValid || !passwordsMatch))
                    }
                    className="w-full py-3 bg-[#131919] text-[#e2dad4] font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === "login"
                      ? loginMethod === "password"
                        ? "Sign In"
                        : "Send Sign-In Link"
                      : "Start Free Trial"}
                    {mode === "login" && loginMethod === "magic" && <Mail className="w-4 h-4" />}
                    {mode === "login" && loginMethod === "password" && <Lock className="w-4 h-4" />}
                  </button>
                </form>

                {/* Forgot password & magic link toggle (login only) */}
                {mode === "login" && (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    {loginMethod === "password" && (
                      <button
                        onClick={() => { setForgotMode(true); setError(""); }}
                        className="text-xs font-sans text-accent hover:underline"
                      >
                        Forgot your password?
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setLoginMethod(loginMethod === "password" ? "magic" : "password");
                        setError("");
                        setPassword("");
                      }}
                      className="text-xs font-sans text-muted-foreground hover:text-foreground flex items-center gap-1.5"
                    >
                      {loginMethod === "password" ? (
                        <>
                          <Mail className="w-3.5 h-3.5" /> Use Magic Link instead
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" /> Use Password instead
                        </>
                      )}
                    </button>
                  </div>
                )}

                <div className="mt-6 text-center border-t border-border pt-5">
                  <p className="text-sm font-sans text-muted-foreground mb-2">
                    {mode === "signup"
                      ? "Already have an account?"
                      : "Don't have an account?"}
                  </p>
                  <button
                    onClick={() => {
                      setMode(mode === "signup" ? "login" : "signup");
                      setError("");
                      setPassword("");
                      setConfirmPassword("");
                    }}
                    className="w-full py-2.5 border border-foreground rounded-sm font-sans font-semibold text-xs tracking-widest uppercase text-foreground hover:bg-muted transition-colors"
                  >
                    {mode === "signup" ? "Sign In" : "Start Free Trial"}
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default Auth;
