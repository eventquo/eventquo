import { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";

import { useAuth } from "@/hooks/useAuth";
import { Navigate, Link, useNavigate, useSearchParams } from "react-router-dom";
import { Mail, Loader2, Lock } from "lucide-react";
import { logFormAttempt } from "@/lib/logFormAttempt";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const Auth = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<"login" | "signup">(searchParams.get("tab") === "signup" ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [phone, setPhone] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);

  // Check if email is super_admin when email changes (debounced)
  useEffect(() => {
    if (mode !== "login") {
      setIsSuperAdmin(false);
      return;
    }
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setIsSuperAdmin(false);
      return;
    }
    const timer = setTimeout(async () => {
      setCheckingEmail(true);
      try {
        const { data } = await supabase.functions.invoke("check-admin-email", {
          body: { email: trimmed },
        });
        setIsSuperAdmin(data?.is_super_admin === true);
      } catch {
        setIsSuperAdmin(false);
      }
      setCheckingEmail(false);
    }, 500);
    return () => clearTimeout(timer);
  }, [email, mode]);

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
    if (error) {
      setError(error.message);
    }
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

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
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

  const handleLoginSubmit = isSuperAdmin ? handlePasswordLogin : handleMagicLink;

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
            className="bg-background border border-border rounded-sm p-8 shadow-sm"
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
            ) : (
              <>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">
                  {mode === "login" ? "Welcome Back" : "Start Your Free Trial"}
                </h1>
                <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                  {mode === "login"
                    ? isSuperAdmin
                      ? "Enter your password to sign in."
                      : "Enter your email and we'll send you a link to sign in."
                    : "14 days free. No credit card required."}
                </p>

                <form onSubmit={mode === "login" ? handleLoginSubmit : handleSignup} className="space-y-4">
                  {mode === "signup" && (
                    <input
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Company / Organization name"
                      required
                      className="w-full px-4 py-3 border border-border rounded-sm font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                    />
                  )}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="your@email.com"
                    required
                    className="w-full px-4 py-3 border border-border rounded-sm font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                  />
                  {mode === "signup" && (
                    <>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Phone number"
                        required
                        className="w-full px-4 py-3 border border-border rounded-sm font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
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
                          <Link to="/conditions" target="_blank" className="text-accent underline hover:no-underline">
                            Terms &amp; Conditions
                          </Link>{" "}
                          and{" "}
                          <Link to="/privacy" target="_blank" className="text-accent underline hover:no-underline">
                            Privacy Policy
                          </Link>
                        </span>
                      </label>
                    </>
                  )}
                  {mode === "login" && isSuperAdmin && (
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        required
                        className="w-full pl-10 pr-4 py-3 border border-border rounded-sm font-sans text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                      />
                    </div>
                  )}
                  {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting || (mode === "signup" && !acceptedTerms) || checkingEmail}
                    className="w-full py-3 bg-[#131919] text-[#e2dad4] font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {(submitting || checkingEmail) && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === "login"
                      ? isSuperAdmin
                        ? "Sign In"
                        : "Send Sign-In Link"
                      : "Start Free Trial"}
                    {mode === "login" && !isSuperAdmin && <Mail className="w-4 h-4" />}
                    {mode === "login" && isSuperAdmin && <Lock className="w-4 h-4" />}
                  </button>
                </form>



                <div className="mt-6 text-center border-t border-border pt-5">
                  <p className="text-sm font-sans text-muted-foreground mb-2">
                    {mode === "signup"
                      ? "Already have an account?"
                      : "Don't have an account?"}
                  </p>
                  <button
                    onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setIsSuperAdmin(false); }}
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
