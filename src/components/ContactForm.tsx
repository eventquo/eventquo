import { useState } from "react";
import { trackEvent } from "@/lib/fbpixel";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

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
      <section className="py-24 bg-muted">
        <div className="container mx-auto px-6 max-w-lg text-center">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
            <CheckCircle className="w-12 h-12 text-accent mx-auto mb-4" />
            <h3 className="text-2xl font-serif font-light text-foreground mb-2">Thank You!</h3>
            <p className="text-muted-foreground font-sans text-sm">
              We've received your inquiry and will be in touch shortly to learn more about your planning business.
            </p>
          </motion.div>
        </div>
      </section>
    );
  }

  return (
    <section className="py-24 bg-muted" id="contact">
      <div className="container mx-auto px-6 max-w-lg">
        <motion.div
          className="text-center mb-10"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4">Get in Touch</p>
          <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">Let's Talk About Your Business</h2>
          <p className="mt-3 text-muted-foreground font-sans text-sm max-w-md mx-auto">
            Whether you're an event planner, wedding coordinator, or DMC — tell us about your business and we'll show you how EventQuo can help.
          </p>
        </motion.div>

        <motion.form
          onSubmit={handleSubmit}
          className="space-y-4"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              placeholder="First name *"
              required
              value={form.first_name}
              onChange={(e) => setForm({ ...form, first_name: e.target.value })}
              maxLength={100}
            />
            <Input
              placeholder="Last name *"
              required
              value={form.last_name}
              onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              maxLength={100}
            />
          </div>
          <Input
            type="email"
            placeholder="Email address *"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            maxLength={255}
          />
          <Input
            type="tel"
            placeholder="Phone number (optional)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            maxLength={20}
          />
          <Textarea
            placeholder="Tell us about your business — team size, types of events you plan, what you're looking for…"
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            rows={4}
            maxLength={1000}
          />
          <Button type="submit" disabled={saving} className="w-full py-3.5 font-sans font-semibold text-xs tracking-widest uppercase">
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Send Inquiry
          </Button>
        </motion.form>
      </div>
    </section>
  );
};

export default ContactForm;
