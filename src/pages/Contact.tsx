import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Mail, Sparkles, Users, Calendar, MessageCircle } from "lucide-react";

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
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "eventquo:form-height" && e.data.formId === CONTACT_FORM_ID && iframeRef.current) {
        iframeRef.current.style.height = e.data.height + "px";
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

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
          <p className="text-xs font-semibold uppercase tracking-[0.25em] brand-eyebrow mb-4">Get in touch</p>
          <h1 className="text-4xl sm:text-5xl font-serif font-light leading-tight text-foreground">
            Let's build something{" "}
            <span className="italic brand-gradient-text">together.</span>
          </h1>
          <p className="mt-6 text-muted-foreground leading-relaxed max-w-md font-sans">
            Whether you're an event planner, wedding coordinator, or DMC — we'd love to learn about your business and show you how EventQuo streamlines your workflow.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {reasons.map((r) => (
              <div key={r.label} className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-border bg-card/50">
                <div className="w-9 h-9 rounded-lg brand-icon-tile flex items-center justify-center shrink-0">
                  <r.icon className="w-4 h-4" />
                </div>
                <span className="text-sm text-foreground">{r.label}</span>
              </div>
            ))}
          </div>

          <div className="mt-10 flex items-center gap-3 text-muted-foreground">
            <Mail className="w-4 h-4" />
            <span className="text-sm">hello@eventquo.com</span>
          </div>
        </motion.div>

        {/* Right — form embed */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          <div className="rounded-2xl overflow-hidden">
            <iframe
              ref={iframeRef}
              src={`/forms/${CONTACT_FORM_ID}?embed=1`}
              style={{ width: "100%", minHeight: "500px", border: "none", background: "transparent" }}
              title="Send us a Message"
            />
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default Contact;
