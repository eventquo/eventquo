import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Mail, Sparkles, Users, Calendar, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import FormRenderer from "@/components/FormRenderer";
import { trackEvent } from "@/lib/fbpixel";
import { logFormAttempt } from "@/lib/logFormAttempt";

const CONTACT_FORM_ID = "b0f08ecf-7026-4650-8c1f-ca6ea9d72ae2";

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
  const [form, setForm] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    const load = async () => {
      const { data: f } = await supabase
        .from("forms")
        .select("*")
        .eq("id", CONTACT_FORM_ID)
        .eq("is_active", true)
        .maybeSingle();
      if (f) setForm(f);
      setLoading(false);
    };
    load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSubmitting(true);
    try {
      const res = await supabase.functions.invoke("submit-form", {
        body: { form_id: form.id, ...values },
      });
      if (res.error) throw res.error;
      setSubmitted(true);
      trackEvent("Lead", { content_name: "Contact Form" });
      logFormAttempt({ form_name: "Contact Form", form_data: { email: values["c8ef4558-e377-4bbd-aedc-107357ff7ac4"] || "" }, status: "success" });
    } catch (err: any) {
      logFormAttempt({ form_name: "Contact Form", form_data: {}, status: "error", error_message: err?.message });
      alert("Something went wrong. Please try again.");
    }
    setSubmitting(false);
  };

  const brandColor = form?.brand_color || "#171a1c";
  const buttonColor = form?.button_color || brandColor;
  const radius = form?.border_radius ?? 12;
  const inputRadius = form?.input_border_radius ?? 6;
  const labelStyle = form?.label_style || "above";
  const buttonStyle = form?.button_style || "filled";
  const buttonIcon = form?.button_icon || null;
  const buttonHoverAnimation = form?.button_hover_animation || "none";
  const padding = form?.form_padding ?? 36;

  const BUTTON_ICONS: Record<string, string> = {
    "arrow-right": `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`,
    send: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/></svg>`,
    check: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
    sparkles: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>`,
    heart: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
  };

  const iconSvg = buttonIcon ? BUTTON_ICONS[buttonIcon] : null;

  const hoverClass: Record<string, string> = {
    none: "",
    scale: "hover:scale-[1.03] transition-transform",
    glow: "hover:shadow-[0_0_20px_rgba(0,0,0,0.2)] transition-shadow",
    slide: "hover:translate-x-1 transition-transform",
    lift: "hover:-translate-y-0.5 hover:shadow-lg transition-all",
  };

  const btnBase = "w-full py-3 text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-2 transition-all";
  const btnStyles: Record<string, string> = {
    filled: `${btnBase} text-white border-none`,
    outline: `${btnBase} bg-transparent border-2`,
    rounded: `${btnBase} text-white border-none rounded-full`,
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

        {/* Right — native form */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          {loading ? (
            <div className="bg-card border border-border rounded-2xl p-10 text-center">
              <p className="text-muted-foreground text-sm">Loading…</p>
            </div>
          ) : !form ? (
            <div className="bg-card border border-border rounded-2xl p-10 text-center">
              <p className="text-muted-foreground text-sm">Form unavailable.</p>
            </div>
          ) : !submitted ? (
            <div className="bg-card border border-border rounded-2xl overflow-hidden" style={{ borderRadius: radius }}>
              <div style={{ padding }}>
                <h2 style={{ fontSize: 24, fontWeight: 700, color: "#1a2238", marginBottom: 6 }}>{form.name}</h2>
                {form.description && <p style={{ fontSize: 15, color: "#555", marginBottom: 24, lineHeight: 1.5 }}>{form.description}</p>}
                {!form.description && <div style={{ marginBottom: 20 }} />}
                <form onSubmit={handleSubmit}>
                  <FormRenderer
                    rawFields={form.fields}
                    values={values}
                    onChange={setValues}
                    brandColor={brandColor}
                    labelStyle={labelStyle}
                    inputBorderRadius={inputRadius}
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`${btnStyles[buttonStyle] || btnStyles.filled} ${hoverClass[buttonHoverAnimation] || ""}`}
                    style={{
                      background: buttonStyle === "outline" ? "transparent" : buttonColor,
                      color: buttonStyle === "outline" ? buttonColor : "#fff",
                      borderColor: buttonStyle === "outline" ? buttonColor : undefined,
                      borderRadius: buttonStyle === "rounded" ? 999 : radius / 1.5,
                      opacity: submitting ? 0.7 : 1,
                      marginTop: 16,
                    }}
                  >
                    {submitting ? "Submitting…" : form.submit_button_text}
                    {iconSvg && !submitting && <span dangerouslySetInnerHTML={{ __html: iconSvg }} />}
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-border rounded-2xl p-10 text-center"
            >
              <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 text-white text-2xl" style={{ background: brandColor }}>✓</div>
              <h2 className="text-xl font-bold text-foreground mb-2">Submitted!</h2>
              <p className="text-muted-foreground text-sm">{form.success_message}</p>
            </motion.div>
          )}
        </motion.div>
      </div>
    </section>
  );
};

export default Contact;
