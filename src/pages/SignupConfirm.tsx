import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, CheckCircle, ArrowRight, Loader2, CreditCard } from "lucide-react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const SignupConfirm = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const type = searchParams.get("type") || "trial";
  const confirmed = searchParams.get("confirmed") === "true";

  const [processing, setProcessing] = useState(false);
  const [redirectingToCheckout, setRedirectingToCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // On email confirmation: use the hydrated session to launch Stripe checkout
  useEffect(() => {
    const hash = window.location.hash;
    if (!(hash.includes("access_token") || confirmed)) return;

    setProcessing(true);
    const timer = setTimeout(async () => {
      setProcessing(false);
      setRedirectingToCheckout(true);

      try {
        // Wait for the setup-account flow to complete (creates org + trial fallback)
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (!user) {
          setCheckoutError("Your session expired. Please sign in to continue.");
          return;
        }

        // Kick off account setup (idempotent) so an org exists before checkout
        await supabase.functions.invoke("setup-account", {
          body: { org_name: user.user_metadata?.org_name },
        });

        const packageId = (user.user_metadata?.selected_package as string) || "package_two";
        const interval = (user.user_metadata?.selected_interval as string) || "monthly";
        const country = (user.user_metadata?.selected_country as string) || "US";

        const { data, error } = await supabase.functions.invoke("create-checkout", {
          body: { packageId, interval, country },
        });

        if (error || !data?.url) {
          setCheckoutError(
            (error as any)?.message || "Could not start checkout. You can complete signup from the Billing page."
          );
          return;
        }

        window.location.href = data.url as string;
      } catch (e: any) {
        setCheckoutError(e?.message || "Something went wrong starting checkout.");
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [confirmed]);

  const isBeta = type === "beta";
  const title = isBeta ? "Thank You for Joining the Beta!" : "Thank You for Signing Up!";
  const subtitle = isBeta
    ? "You're one step away from becoming a Beta Founder."
    : "Confirm your email to complete your subscription.";

  return (
    <>
      <Helmet>
        <title>{redirectingToCheckout ? "Redirecting to Checkout" : "Confirm Your Email"} | EventQuo</title>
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
            ) : redirectingToCheckout ? (
              <motion.div
                key="checkout"
                className="bg-background border border-border rounded-xl p-10 shadow-sm text-center"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-6">
                  {checkoutError ? (
                    <CreditCard className="w-10 h-10 text-accent" />
                  ) : (
                    <Loader2 className="w-10 h-10 text-accent animate-spin" />
                  )}
                </div>
                <h1 className="text-2xl font-serif font-medium text-foreground mb-3">
                  {checkoutError ? "Almost there" : "Taking you to secure checkout…"}
                </h1>
                <p className="text-muted-foreground font-sans text-sm leading-relaxed mb-6">
                  {checkoutError
                    ? checkoutError
                    : "We're preparing your subscription with Stripe. Don't close this window."}
                </p>
                {checkoutError && (
                  <button
                    onClick={() => navigate("/admin/billing", { replace: true })}
                    className="inline-flex items-center gap-2 px-8 py-3.5 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors"
                  >
                    Go to Billing <ArrowRight className="w-4 h-4" />
                  </button>
                )}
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
                <h1 className="text-3xl font-serif font-medium text-foreground mb-3">{title}</h1>
                <p className="text-muted-foreground font-sans text-sm leading-relaxed mb-2">{subtitle}</p>
                <p className="text-foreground font-sans font-medium mb-8">
                  Please check your email and click the confirmation link. You'll be sent straight to secure checkout to finish setting up your subscription.
                </p>

                <div className="bg-muted border border-border rounded-lg p-5 text-left mb-6">
                  <p className="text-xs font-sans text-muted-foreground leading-relaxed">
                    ⚠️ Can't find the email? Check your <strong>Junk</strong> or <strong>Spam</strong> folder. The email comes from <strong>EventQuo</strong> and may take a minute to arrive.
                  </p>
                </div>

                {isBeta && (
                  <div className="bg-accent/5 border border-accent/20 rounded-lg p-5 text-left">
                    <p className="text-xs font-sans text-foreground leading-relaxed">
                      🎉 <strong>Your beta spot is secured!</strong> Once you confirm your email, you'll get full Business tier access for 6 months as a Beta Founder.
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
