import { useEffect } from "react";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { CheckCircle, Mail, ClipboardList, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { trackEvent } from "@/lib/fbpixel";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const steps = [
  {
    icon: Mail,
    number: "1",
    title: "Check Your Email",
    description: "Your receipt and booking confirmation have been sent to your inbox.",
  },
  {
    icon: ClipboardList,
    number: "2",
    title: "Complete Your Questionnaire",
    description:
      "Fill out our deep-dive travel preferences questionnaire so we can craft the perfect itinerary.",
  },
  {
    icon: Sparkles,
    number: "3",
    title: "We Begin Crafting",
    description:
      "Our local experts start building your bespoke Okanagan itinerary — sit back and get excited!",
  },
];

const ThankYou = () => {
  useEffect(() => {
    trackEvent("Purchase", { content_name: "Event Booking" });
  }, []);

  return (
    <>
      <Helmet>
        <title>Thank You | The Itinerary Assistant</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <Navbar />

      <main className="pt-28 pb-24 min-h-screen bg-cream">
        <div className="container mx-auto px-6 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="mb-6"
          >
            <CheckCircle className="w-20 h-20 text-accent mx-auto" />
          </motion.div>

          <motion.h1
            className="text-4xl md:text-5xl font-serif font-light text-foreground mb-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            Your Okanagan Escape is{" "}
            <span className="text-accent italic">Officially in Motion!</span>
          </motion.h1>

          <motion.p
            className="text-muted-foreground font-sans max-w-lg mx-auto mb-16"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.4 }}
          >
            Thank you for choosing The Itinerary Assistant. Here's what happens next:
          </motion.p>

          <div className="grid md:grid-cols-3 gap-10 max-w-4xl mx-auto mb-16">
            {steps.map((step, i) => (
              <motion.div
                key={step.number}
                className="bg-background rounded-sm border border-border p-8 shadow-sm"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.5 + i * 0.15 }}
              >
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-accent/10 text-accent mb-4">
                  <step.icon className="w-5 h-5" />
                </div>
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-2">
                  Step {step.number}
                </p>
                <h3 className="text-lg font-serif font-medium text-foreground mb-2">
                  {step.title}
                </h3>
                <p className="text-muted-foreground font-sans text-sm leading-relaxed">
                  {step.description}
                </p>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 1 }}
          >
            <Link
              to="/"
              className="inline-block px-8 py-3.5 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors"
            >
              Return Home
            </Link>
          </motion.div>
        </div>
      </main>

      <Footer />
    </>
  );
};

export default ThankYou;
