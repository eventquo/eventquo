import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, CheckCircle, ArrowRight, Loader2 } from "lucide-react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const SignupConfirm = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const type = searchParams.get("type") || "trial"; // "beta" or "trial"
  const confirmed = searchParams.get("confirmed") === "true";

  const [isConfirmed, setIsConfirmed] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [countdown, setCountdown] = useState(5);

  // Detect auth tokens in the URL hash (email confirmation callback)
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("access_token") || confirmed) {
      setProcessing(true);
      // Give the Supabase client time to process the hash tokens
      const timer = setTimeout(async () => {
        // Sign out so they start fresh on the login page
        await supabase.auth.signOut();
        setProcessing(false);
        setIsConfirmed(true);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [confirmed]);

  // Countdown redirect after confirmation
  useEffect(() => {
    if (!isConfirmed) return;
    if (countdown <= 0) {
      navigate("/auth", { replace: true });
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [isConfirmed, countdown, navigate]);

  const isBeta = type === "beta";
  const title = isBeta ? "Thank You for Joining the Beta!" : "Thank You for Signing Up!";
  const subtitle = isBeta
    ? "You're one step away from becoming a Beta Founder."
    : "You're one step away from starting your free trial.";

  return (
    <>
      <Helmet>
        <title>{isConfirmed ? "Email Confirmed" : "Confirm Your Email"} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <Navbar />

      <main className="pt-28 pb-24 min-h-screen bg-cream">
        <div className="container mx-auto px-6 max-w-lg">
          <AnimatePresence mode="wait">
            {processing ? (
              <motion.div
                key="processing"
                className="text-center py-16"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Loader2 className="w-12 h-12 text-accent mx-auto mb-4 animate-spin" />
                <h1 className="text-2xl font-serif font-medium text-foreground">Confirming your email…</h1>
              </motion.div>
            ) : isConfirmed ? (
              <motion.div
                key="confirmed"
                className="bg-background border border-border rounded-xl p-10 shadow-sm text-center"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
              >
                <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-6">
                  <CheckCircle className="w-10 h-10 text-green-600" />
                </div>
                <h1 className="text-3xl font-serif font-medium text-foreground mb-3">
                  Email Confirmed!
                </h1>
                <p className="text-muted-foreground font-sans text-sm leading-relaxed mb-8">
                  {isBeta
                    ? "Your Beta Founder account is ready. Sign in to start exploring EventQuo."
                    : "Your account is ready. Sign in to start your free trial."}
                </p>
                <button
                  onClick={() => navigate("/auth", { replace: true })}
                  className="inline-flex items-center gap-2 px-8 py-3.5 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors"
                >
                  Sign In <ArrowRight className="w-4 h-4" />
                </button>
                <p className="text-xs text-muted-foreground font-sans mt-4">
                  Redirecting in {countdown} second{countdown !== 1 ? "s" : ""}…
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="pending"
                className="bg-background border border-border rounded-xl p-10 shadow-sm text-center"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-6">
                  <Mail className="w-10 h-10 text-accent" />
                </div>
                <h1 className="text-3xl font-serif font-medium text-foreground mb-3">
                  {title}
                </h1>
                <p className="text-muted-foreground font-sans text-sm leading-relaxed mb-2">
                  {subtitle}
                </p>
                <p className="text-foreground font-sans font-medium mb-8">
                  Please check your email and click the confirmation link to verify your address.
                </p>

                <div className="bg-muted border border-border rounded-lg p-5 text-left mb-6">
                  <p className="text-xs font-sans text-muted-foreground leading-relaxed">
                    ⚠️ Can't find the email? Check your <strong>Junk</strong> or <strong>Spam</strong> folder. 
                    The email comes from <strong>EventQuo</strong> and may take a minute to arrive.
                  </p>
                </div>

                {isBeta && (
                  <div className="bg-accent/5 border border-accent/20 rounded-lg p-5 text-left">
                    <p className="text-xs font-sans text-foreground leading-relaxed">
                      🎉 <strong>Your beta spot is secured!</strong> Once you confirm your email, 
                      you'll get full Business tier access for 6 months as a Beta Founder.
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <Footer />
    </>
  );
};

export default SignupConfirm;
