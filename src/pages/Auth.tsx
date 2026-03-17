import { useState, useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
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

                {/* Social login divider */}
                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-background px-2 text-muted-foreground font-sans">or continue with</span>
                  </div>
                </div>

                {/* Social login buttons */}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      setError("");
                      const { error } = await lovable.auth.signInWithOAuth("google", {
                        redirect_uri: window.location.origin,
                      });
                      if (error) setError(error.message);
                    }}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 border border-border rounded-sm font-sans text-sm hover:bg-muted transition-colors"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                    </svg>
                    Google
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setError("");
                      const { error } = await lovable.auth.signInWithOAuth("apple", {
                        redirect_uri: window.location.origin,
                      });
                      if (error) setError(error.message);
                    }}
                    className="flex items-center justify-center gap-2 py-2.5 px-4 border border-border rounded-sm font-sans text-sm hover:bg-muted transition-colors"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M17.05 20.28c-.98.95-2.05.88-3.08.4-1.09-.5-2.08-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                    </svg>
                    Apple
                  </button>
                </div>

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
