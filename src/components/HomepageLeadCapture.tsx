import { useState } from "react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, Gift } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/fbpixel";
import { toast } from "sonner";
import { logFormAttempt } from "@/lib/logFormAttempt";

const HomepageLeadCapture = () => {
  const [form, setForm] = useState({ first_name: "", email: "" });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke("contact-form", {
        body: {
          first_name: form.first_name,
          last_name: "",
          email: form.email,
          phone: "",
          message: "Requested free Okanagan event planning checklist",
          source: "homepage_lead_magnet",
        },
      });
      if (error) throw error;
      setSubmitted(true);
      trackEvent("Lead", { content_name: "Homepage Lead Magnet" });
      logFormAttempt({ form_name: "Homepage Lead Magnet", form_data: { email: form.email }, status: "success" });
    } catch (err: any) {
      toast.error("Something went wrong. Please try again.");
      logFormAttempt({ form_name: "Homepage Lead Magnet", form_data: { email: form.email }, status: "error", error_message: err?.message || "Unknown error" });
    }
    setSaving(false);
  };

  return (
    <section className="py-20 md:py-28 bg-primary relative overflow-hidden" id="free-guide">
      {/* Subtle texture */}
      <div className="absolute inset-0 opacity-5">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_40%,hsl(var(--accent))_0%,transparent_50%)]" />
      </div>

      <div className="relative z-10 container mx-auto px-6">
        <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-12 items-center">
          {/* Copy */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/20 mb-6">
              <Gift className="w-4 h-4 text-accent" />
              <span className="text-accent font-sans text-xs font-semibold tracking-widest uppercase">
                Free Resource
              </span>
            </div>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-cream leading-tight mb-4">
               Get Your Free Okanagan{" "}
               <span className="text-accent italic text-gray-500">Event Planning</span> Checklist
            </h2>
            <p className="text-cream/70 font-sans text-sm leading-relaxed mb-4">
              Not sure where to start? Our insider checklist covers the best
              times to visit, must-see spots, packing tips, and local secrets
              that most tourists miss.
            </p>
            <ul className="space-y-2">
              {[
                "Best wineries & hidden gems by season",
                "Day-by-day packing guide for the Okanagan",
                "Top local dining & activity recommendations",
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-cream/80 font-sans text-sm"
                >
                  <CheckCircle className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Form */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.15 }}
          >
            {submitted ? (
              <div className="bg-background rounded-sm p-8 text-center shadow-xl">
                <CheckCircle className="w-12 h-12 text-accent mx-auto mb-4" />
                <h3 className="text-xl font-serif font-medium text-foreground mb-2">
                  Check Your Inbox!
                </h3>
                <p className="text-muted-foreground font-sans text-sm">
                  Your free checklist is on its way. We'll also send you a few
                  tips to make the most of your Okanagan event.
                </p>
              </div>
            ) : (
              <div className="bg-background rounded-sm p-8 shadow-xl">
                <h3 className="text-lg font-serif font-medium text-foreground mb-1">
                  Send Me the Free Checklist
                </h3>
                <p className="text-muted-foreground font-sans text-xs mb-6">
                  Enter your name and email — it's completely free.
                </p>
                <form onSubmit={handleSubmit} className="space-y-3">
                  <Input
                    placeholder="First name *"
                    required
                    value={form.first_name}
                    onChange={(e) =>
                      setForm({ ...form, first_name: e.target.value })
                    }
                    maxLength={100}
                  />
                  <Input
                    type="email"
                    placeholder="Email address *"
                    required
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    maxLength={255}
                  />
                  <Button
                    type="submit"
                    disabled={saving}
                    className="w-full py-3.5 font-sans font-semibold text-xs tracking-widest uppercase bg-accent text-accent-foreground hover:bg-accent/90"
                  >
                    {saving && (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    )}
                    Get My Free Checklist
                  </Button>
                  <p className="text-muted-foreground/60 font-sans text-[10px] text-center">
                    No spam, ever. Unsubscribe anytime.
                  </p>
                </form>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HomepageLeadCapture;
