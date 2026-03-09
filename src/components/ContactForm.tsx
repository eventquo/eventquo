import { useState } from "react";
import { trackEvent } from "@/lib/fbpixel";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, Mail, Phone, ArrowRight, Sparkles, Users, Calendar, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const reasons = [
  { icon: Sparkles, label: "See a live demo" },
  { icon: Users, label: "Learn about pricing" },
  { icon: Calendar, label: "Discuss your workflow" },
  { icon: MessageCircle, label: "General inquiry" },
];

const ContactForm = () => {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "", message: "" });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke("contact-form", { body: form });
      if (error) throw error;
      setSubmitted(true);
      trackEvent("Lead", { content_name: "Contact Form" });
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
    setSaving(false);
  };

  if (submitted) {
    return (
      <section className="min-h-[80vh] flex items-center justify-center bg-cream">
        <motion.div
          className="text-center max-w-md px-6"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-8 h-8 text-accent" />
          </div>
          <h3 className="text-3xl font-serif font-light text-foreground mb-3">Message Sent</h3>
          <p className="text-muted-foreground font-sans text-sm leading-relaxed">
            We've received your inquiry and will be in touch within one business day to learn more about your planning business.
          </p>
        </motion.div>
      </section>
    );
  }

  return (
    <section className="min-h-[80vh] bg-cream" id="contact">
      <div className="container mx-auto px-6 py-16 md:py-24">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-20 items-start max-w-6xl mx-auto">

          {/* Left — Info */}
          <motion.div
            className="lg:sticky lg:top-32"
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <p className="text-accent font-sans text-[11px] tracking-[0.35em] uppercase font-semibold mb-4">
              Get in Touch
            </p>
            <h2 className="text-4xl md:text-5xl font-serif font-light text-foreground leading-tight mb-5">
              Let's build something
              <span className="block text-accent">together.</span>
            </h2>
            <p className="text-muted-foreground font-sans text-sm leading-relaxed max-w-md mb-10">
              Whether you're an event planner, wedding coordinator, or DMC — we'd love to learn about your business and show you how EventQuo streamlines your workflow.
            </p>

            {/* Reason chips */}
            <div className="grid grid-cols-2 gap-3 mb-10">
              {reasons.map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 p-3.5 rounded-lg border border-border bg-background/60 backdrop-blur-sm"
                >
                  <div className="w-8 h-8 rounded-md bg-accent/10 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-accent" />
                  </div>
                  <span className="text-xs font-sans font-medium text-foreground">{label}</span>
                </div>
              ))}
            </div>

            {/* Direct contact */}
            <div className="space-y-3">
              <a
                href="mailto:hello@eventquo.com"
                className="flex items-center gap-3 text-sm font-sans text-muted-foreground hover:text-foreground transition-colors group"
              >
                <div className="w-9 h-9 rounded-full border border-border flex items-center justify-center group-hover:border-accent transition-colors">
                  <Mail className="w-4 h-4" />
                </div>
                hello@eventquo.com
              </a>
              <a
                href="tel:+17785551234"
                className="flex items-center gap-3 text-sm font-sans text-muted-foreground hover:text-foreground transition-colors group"
              >
                <div className="w-9 h-9 rounded-full border border-border flex items-center justify-center group-hover:border-accent transition-colors">
                  <Phone className="w-4 h-4" />
                </div>
                +1 (778) 555-1234
              </a>
            </div>
          </motion.div>

          {/* Right — Form */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <div className="bg-background border border-border rounded-xl p-8 md:p-10 shadow-sm">
              <h3 className="text-lg font-serif font-medium text-foreground mb-1">Send us a message</h3>
              <p className="text-muted-foreground font-sans text-xs mb-7">
                Fill out the form below and we'll get back to you promptly.
              </p>

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-sans font-semibold tracking-wider uppercase text-muted-foreground">
                      First name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      required
                      value={form.first_name}
                      onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                      maxLength={100}
                      className="h-11 text-base md:text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-sans font-semibold tracking-wider uppercase text-muted-foreground">
                      Last name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      required
                      value={form.last_name}
                      onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                      maxLength={100}
                      className="h-11 text-base md:text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-sans font-semibold tracking-wider uppercase text-muted-foreground">
                    Email <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    maxLength={255}
                    className="h-11 text-base md:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-sans font-semibold tracking-wider uppercase text-muted-foreground">
                    Phone <span className="text-muted-foreground/50 font-normal normal-case">(optional)</span>
                  </label>
                  <Input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    maxLength={20}
                    className="h-11 text-base md:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-sans font-semibold tracking-wider uppercase text-muted-foreground">
                    Message
                  </label>
                  <Textarea
                    placeholder="Tell us about your business — team size, types of events you plan, what you're looking for…"
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    rows={4}
                    maxLength={1000}
                    className="resize-none text-base md:text-sm"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={saving}
                  className="w-full h-12 font-sans font-semibold text-xs tracking-widest uppercase group"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  ) : (
                    <ArrowRight className="w-4 h-4 mr-2 transition-transform group-hover:translate-x-1" />
                  )}
                  Send Inquiry
                </Button>

                <p className="text-[10px] font-sans text-muted-foreground/60 text-center leading-relaxed">
                  By submitting, you agree to our privacy policy. We'll never share your information.
                </p>
              </form>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default ContactForm;
