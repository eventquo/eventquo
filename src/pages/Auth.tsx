import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { Mail, Loader2, ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const Auth = () => {
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"login" | "signup" | "magic">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  const handleLogin = async (e: React.FormEvent) => {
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
    } else {
      setSent(true);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: window.location.origin + "/dashboard" },
    });

    if (signUpError) {
      setError(signUpError.message);
      setSubmitting(false);
      return;
    }

    if (data.user && !data.session) {
      setSent(true);
      setSubmitting(false);
      return;
    }

    if (data.session) {
      const { error: setupError } = await supabase.functions.invoke("setup-account", {
        body: { org_name: orgName.trim() || undefined },
      });
      if (setupError && !setupError.message?.includes("already set up")) {
        setError("Account created but setup failed. Please contact support.");
      }
    }
    setSubmitting(false);
  };

  const sentMessage = mode === "magic"
    ? "We've sent a sign-in link to"
    : "We've sent a confirmation link to";

  return (
    <>
      <Helmet>
        <title>{mode === "login" ? "Sign In" : mode === "signup" ? "Start Free Trial" : "Sign In"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />
      <main className="pt-28 pb-24 min-h-screen bg-cream">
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
                  {sentMessage} <strong>{email}</strong>. Click the link to sign in.
                </p>
                <p className="text-muted-foreground font-sans text-xs mt-3 bg-muted p-3 rounded-sm">
                  ⚠️ Can't find it? Check your <strong>Junk</strong> or <strong>Spam</strong> folder.
                </p>
                <button
                  onClick={async () => {
                    setSubmitting(true);
                    setError("");
                    if (mode === "magic") {
                      const { error } = await supabase.auth.signInWithOtp({
                        email: email.trim(),
                        options: { emailRedirectTo: window.location.origin + "/dashboard" },
                      });
                      if (error) setError(error.message);
                    } else {
                      const { error } = await supabase.auth.resend({
                        type: "signup",
                        email: email.trim(),
                        options: { emailRedirectTo: window.location.origin + "/dashboard" },
                      });
                      if (error) setError(error.message);
                    }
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
                  {mode === "login" ? "Welcome Back" : mode === "signup" ? "Start Your Free Trial" : "Sign In with Magic Link"}
                </h1>
                <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                  {mode === "login"
                    ? "Sign in to your EventQuo account."
                    : mode === "signup"
                    ? "14 days free. No credit card required."
                    : "Enter your email and we'll send you a link to sign in."}
                </p>

                {mode === "magic" ? (
                  <form onSubmit={handleMagicLink} className="space-y-4">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      required
                      className="w-full px-4 py-3 border border-border rounded-sm font-sans text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                    />
                    {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      Send Magic Link
                      <Mail className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={mode === "login" ? handleLogin : handleSignup} className="space-y-4">
                    {mode === "signup" && (
                      <input
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="Company / Organization name"
                        className="w-full px-4 py-3 border border-border rounded-sm font-sans text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                      />
                    )}
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      required
                      className="w-full px-4 py-3 border border-border rounded-sm font-sans text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      required
                      minLength={6}
                      className="w-full px-4 py-3 border border-border rounded-sm font-sans text-sm focus:outline-none focus:ring-2 focus:ring-accent bg-background text-foreground"
                    />
                    {error && <p className="text-destructive text-sm font-sans">{error}</p>}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {mode === "login" ? "Sign In" : "Start Free Trial"}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                )}

                <div className="mt-6 space-y-2 text-center">
                  {mode === "login" && (
                    <button
                      onClick={() => { setMode("magic"); setError(""); }}
                      className="text-sm font-sans text-accent hover:underline block w-full"
                    >
                      Sign in with magic link instead →
                    </button>
                  )}
                  {mode === "magic" && (
                    <button
                      onClick={() => { setMode("login"); setError(""); }}
                      className="text-sm font-sans text-accent hover:underline block w-full"
                    >
                      Sign in with password instead →
                    </button>
                  )}
                  <button
                    onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); }}
                    className="text-sm font-sans text-accent hover:underline block w-full"
                  >
                    {mode === "signup"
                      ? "Already have an account? Sign in →"
                      : "Don't have an account? Start free trial →"}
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
