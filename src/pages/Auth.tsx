import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { Mail, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const Auth = () => {
  const { user, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) return null;
  if (user) {
    // Show sign-out option instead of just redirecting (prevents being trapped)
    return (
      <>
        <Navbar />
        <main className="pt-28 pb-24 min-h-screen bg-cream">
          <div className="container mx-auto px-6 max-w-md text-center">
            <motion.div
              className="bg-background border border-border rounded-sm p-8 shadow-sm"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <h1 className="text-2xl font-serif font-medium text-foreground mb-4">You're signed in</h1>
              <p className="text-muted-foreground font-sans text-sm mb-6">Signed in as {user.email}</p>
              <div className="space-y-3">
                <a
                  href="/dashboard"
                  className="block w-full py-3 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors text-center"
                >
                  Go to Dashboard
                </a>
                <button
                  onClick={() => {
                    supabase.auth.signOut().then(() => {
                      localStorage.clear();
                      window.location.replace("/");
                    }).catch(() => {
                      localStorage.clear();
                      window.location.replace("/");
                    });
                  }}
                  className="w-full py-3 border border-border text-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-muted transition-colors"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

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

  return (
    <>
      <Helmet>
        <title>Sign In | The Itinerary Assistant</title>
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
                  We've sent a magic link to <strong>{email}</strong>. Click the link to sign in.
                </p>
              </div>
            ) : (
              <>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-2 text-center">
                  Sign In
                </h1>
                <p className="text-muted-foreground font-sans text-sm text-center mb-6">
                  Enter your email to receive a magic sign-in link.
                </p>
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
                  </button>
                </form>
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
