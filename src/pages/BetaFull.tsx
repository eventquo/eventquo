import { Helmet } from "react-helmet-async";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { motion } from "framer-motion";
import { Users, Sparkles, Tag } from "lucide-react";
import { Link } from "react-router-dom";

const BetaFull = () => {
  return (
    <>
      <Helmet>
        <title>Beta Program Full | EventQuo — 50% Off for 6 Months</title>
        <meta
          name="description"
          content="Our beta program is full, but we have an exclusive 50% off offer for the first 6 months. Don't miss out!"
        />
      </Helmet>

      <Navbar />
      <main className="min-h-[70vh]">
        <section className="py-20 md:py-32 bg-primary">
          <div className="container mx-auto px-6 max-w-2xl">
            <motion.div
              className="text-center"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <div className="w-20 h-20 rounded-full bg-accent/20 flex items-center justify-center mx-auto mb-8">
                <Users className="w-10 h-10 text-accent" />
              </div>
              <h1 className="text-3xl md:text-5xl font-serif font-medium text-primary-foreground leading-tight mb-6">
                Sorry, the Beta Program is Full
              </h1>
              <p className="text-lg text-primary-foreground/70 font-sans mb-12">
                All beta spots have been claimed — but we don't want you to miss out entirely.
              </p>
            </motion.div>

            <motion.div
              className="bg-card border border-accent/30 rounded-sm p-8 md:p-12 shadow-2xl"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3 }}
            >
              <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-accent/10 border border-accent/30 rounded-full mb-6">
                  <Tag className="w-4 h-4 text-accent" />
                  <span className="text-sm font-sans font-bold text-accent uppercase tracking-wider">
                    Exclusive Offer
                  </span>
                </div>
                <h2 className="text-2xl md:text-3xl font-serif font-medium text-foreground mb-3">
                  Get <span className="text-accent">50% Off</span> for Your First 6 Months
                </h2>
                <p className="text-muted-foreground font-sans">
                  Use the code below at checkout to save 50% on any plan for your first 6 months with EventQuo.
                </p>
              </div>

              <div className="bg-muted border border-border rounded-sm p-6 text-center mb-8">
                <p className="text-xs text-muted-foreground font-sans uppercase tracking-wider mb-2">
                  Your Coupon Code
                </p>
                <p className="text-3xl font-mono font-bold text-accent tracking-widest select-all">
                  bKj9LvCZ
                </p>
                <p className="text-xs text-muted-foreground font-sans mt-2">
                  50% off · First 6 months · Any plan
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  to="/auth"
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-accent text-accent-foreground font-sans font-bold text-sm tracking-widest uppercase rounded-sm hover:bg-[hsl(var(--gold-dark))] transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  Sign Up Now
                </Link>
                <Link
                  to="/"
                  className="inline-flex items-center justify-center px-8 py-4 border border-border text-foreground font-sans font-bold text-sm tracking-widest uppercase rounded-sm hover:bg-muted transition-colors"
                >
                  Learn More
                </Link>
              </div>

              <p className="text-xs text-muted-foreground font-sans text-center mt-6">
                Apply the coupon code during checkout after selecting your plan.
              </p>
            </motion.div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default BetaFull;
