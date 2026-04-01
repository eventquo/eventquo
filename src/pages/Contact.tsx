import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle, Mail, ArrowRight, Sparkles, Users, Calendar, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { trackEvent } from "@/lib/fbpixel";
import { logFormAttempt } from "@/lib/logFormAttempt";

const reasons = [
  { icon: Sparkles, label: "See a live demo" },
  { icon: Users, label: "Learn about pricing" },
  { icon: Calendar, label: "Discuss your workflow" },
  { icon: MessageCircle, label: "General inquiry" },
];

const Contact = () => {
  return (
    <>
      <SEO
        title="Contact Us | EventQuo"
        description="Get in touch with EventQuo — the all-in-one CRM for event and wedding planners. We'd love to learn about your business."
        path="/contact-eventquo"
      />

      <Navbar />

      <main className="pt-28 bg-cream">
        <ContactSection />
      </main>

      <Footer />
    </>
  );
};

const ContactSection = () => {
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", message: "" });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await supabase.functions.invoke("submit-form", {
        body: {
          form_id: "b0f08ecf-7026-4650-8c1f-ca6ea9d72ae2",
          // Map values to the form field IDs
          "5eefaee8-c632-4f71-9ef4-bf28e1b1e7e5": form.first_name,
          "2053c8b5-a524-4992-a367-267463316b3c": form.last_name,
          "c8ef4558-e377-4bbd-aedc-107357ff7ac4": form.email,
          "a3925a66-bfd9-41b2-aa50-c229d457fb32": form.message,
        },
      });
      if (res.error) throw res.error;
      setSubmitted(true);
      trackEvent("Lead", { content_name: "Contact Form" });
      logFormAttempt({ form_name: "Contact Form", form_data: { email: form.email }, status: "success" });
    } catch (err: any) {
      toast.error("Something went wrong. Please try again.");
      logFormAttempt({ form_name: "Contact Form", form_data: { email: form.email }, status: "error", error_message: err?.message || "Unknown error" });
    }
    setSaving(false);
  };

  return (
    <section className="py-20 sm:py-28 px-4">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-24">
        {/* Left — intro */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex flex-col justify-center"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-muted-foreground mb-4">Get in touch</p>
          <h1 className="text-4xl sm:text-5xl font-bold leading-tight text-foreground">
            Let's build something{" "}
            <span className="text-accent">together.</span>
          </h1>
          <p className="mt-6 text-muted-foreground leading-relaxed max-w-md">
            Whether you're an event planner, wedding coordinator, or DMC — we'd love to learn about your business and show you how EventQuo streamlines your workflow.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {reasons.map((r) => (
              <div key={r.label} className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-border bg-card/50">
                <r.icon className="w-5 h-5 text-muted-foreground shrink-0" />
                <span className="text-sm text-foreground">{r.label}</span>
              </div>
            ))}
          </div>

          <div className="mt-10 flex items-center gap-3 text-muted-foreground">
            <Mail className="w-4 h-4" />
            <span className="text-sm">hello@eventquo.com</span>
          </div>
        </motion.div>

        {/* Right — form */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <iframe
              src="https://wbidlizbdvoqneagxddb.supabase.co/functions/v1/submit-form?form_id=b0f08ecf-7026-4650-8c1f-ca6ea9d72ae2&embed=1"
              style={{ width: "100%", minHeight: "500px", border: "none" }}
              title="Send us a Message"
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default Contact;
