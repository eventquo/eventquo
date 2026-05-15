import { useState, useEffect } from "react";
import { trackEvent } from "@/lib/fbpixel";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { logFormAttempt } from "@/lib/logFormAttempt";

const LeadCapturePopup = () => {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (loading || user) return;
    const dismissed = sessionStorage.getItem("lead-popup-dismissed");
    if (dismissed) return;

    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0) {
        setOpen(true);
        document.removeEventListener("mouseout", handleMouseLeave);
      }
    };

    document.addEventListener("mouseout", handleMouseLeave);
    return () => document.removeEventListener("mouseout", handleMouseLeave);
  }, [user, loading]);

  const handleClose = () => {
    setOpen(false);
    sessionStorage.setItem("lead-popup-dismissed", "true");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const nameParts = form.name.trim().split(/\s+/);
      const firstName = nameParts[0] || "";
      const lastName = nameParts.slice(1).join(" ") || "";

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/contact-form`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            email: form.email.trim(),
            phone: form.phone.trim(),
            message: "50% off subscriber — exit-intent popup",
            source: "exit_intent_50off",
          }),
        }
      );

      if (!res.ok) throw new Error("Failed to submit");

      trackEvent("Lead", { content_name: "Exit-Intent Popup" });
      toast.success("You're subscribed! Check your inbox for your 50% discount.");
      logFormAttempt({ form_name: "Exit-Intent Popup", form_data: { email: form.email }, status: "success" });
      handleClose();
    } catch (err: any) {
      toast.error("Something went wrong. Please try again.");
      logFormAttempt({ form_name: "Exit-Intent Popup", form_data: { email: form.email }, status: "error", error_message: err?.message || "Unknown error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-navy-dark/60 backdrop-blur-sm" onClick={handleClose} />
          <motion.div
            className="relative bg-background rounded-sm shadow-2xl max-w-md w-full p-8 md:p-10"
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.3 }}
          >
            <button
              onClick={handleClose}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Close"
            >
              <X size={20} />
            </button>
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-2 text-gray-500">
              Exclusive Offer
            </p>
            <h3 className="text-2xl md:text-3xl font-serif font-light text-foreground mb-2">
              50% Off Your First Itinerary Draft
            </h3>
            <p className="text-muted-foreground font-sans text-sm mb-6">
              Subscribe now and receive an exclusive discount on your first custom
              Okanagan itinerary.
            </p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <input
                type="text"
                placeholder="Your Name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-4 py-3 bg-muted border border-border rounded-sm text-base font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <input
                type="email"
                placeholder="Email Address"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-4 py-3 bg-muted border border-border rounded-sm text-base font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <div>
                <input
                  type="tel"
                  placeholder="Phone Number"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-4 py-3 bg-muted border border-border rounded-sm text-base font-sans text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
                />
                <p className="text-muted-foreground text-[10px] font-sans mt-1.5">
                  By providing your phone number, you consent to receiving SMS
                  updates about your itinerary.
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 bg-primary text-primary-foreground font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-navy-light transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Claim My 50% Discount
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default LeadCapturePopup;
