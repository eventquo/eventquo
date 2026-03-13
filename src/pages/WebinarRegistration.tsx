import { useState } from "react";
import { motion } from "framer-motion";
import { Helmet } from "react-helmet-async";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  CheckCircle,
  Calendar,
  Clock,
  Video,
  Users,
  Gift,
  Mail,
  Share2,
  Copy,
  ArrowRight,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { logFormAttempt } from "@/lib/logFormAttempt";
import logoWhite from "@/assets/logo-white-transparent.png";

const EVENT_DATE = "Friday, March 14, 2025";
const EVENT_TIME = "11:00 AM – 12:00 PM PST";
const MEET_LINK = "https://meet.google.com/rmh-iocw-mip";
const DIAL_IN = "+1 613-916-3269 PIN: 831 497 487#";
const REGISTRATION_URL = "https://eventquo.lovable.app/webinar";

const WebinarRegistration = () => {
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    company_name: "",
  });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { error } = await supabase.functions.invoke("register-webinar", {
        body: {
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email,
          company_name: form.company_name,
        },
      });
      if (error) throw error;
      setSubmitted(true);
      logFormAttempt({
        form_name: "Webinar Registration",
        form_data: { email: form.email },
        status: "success",
      });
    } catch (err: any) {
      toast.error("Something went wrong. Please try again.");
      logFormAttempt({
        form_name: "Webinar Registration",
        form_data: { email: form.email },
        status: "error",
        error_message: err?.message || "Unknown error",
      });
    }
    setSaving(false);
  };

  const copyLink = () => {
    navigator.clipboard.writeText(REGISTRATION_URL);
    toast.success("Link copied! Share it with your friends.");
  };

  const shareText = encodeURIComponent(
    `Join me for the EventQuo Live Demo! Learn how to streamline your event planning business. Register free: ${REGISTRATION_URL}`
  );

  return (
    <>
      <Helmet>
        <title>EventQuo Live Demo – Free Webinar Registration</title>
        <meta
          name="description"
          content="Join the EventQuo Live Demo webinar on March 14. See the CRM in action, ask questions live, and get a special offer."
        />
      </Helmet>

      <div className="min-h-screen bg-primary">
        {/* Nav bar */}
        <nav className="border-b border-accent/10">
          <div className="container mx-auto px-6 py-4 flex items-center justify-between">
            <a href="/">
              <img src={logoWhite} alt="EventQuo" className="h-8" />
            </a>
            <span className="hidden sm:inline text-accent/60 font-sans text-xs tracking-widest uppercase">
              Live Demonstration
            </span>
          </div>
        </nav>

        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 opacity-[0.03]">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,hsl(var(--accent))_0%,transparent_50%)]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_70%,hsl(var(--gold-dark))_0%,transparent_50%)]" />
          </div>

          <div className="relative z-10 container mx-auto px-6 py-16 md:py-24">
            <div className="max-w-5xl mx-auto grid lg:grid-cols-5 gap-12 lg:gap-16 items-start">
              {/* Left – Copy (3 cols) */}
              <motion.div
                className="lg:col-span-3"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                {/* Badge */}
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/15 mb-6">
                  <Video className="w-4 h-4 text-accent" />
                  <span className="text-accent font-sans text-xs font-semibold tracking-widest uppercase">
                    Free Live Event
                  </span>
                </div>

                <h1 className="text-4xl md:text-5xl lg:text-[3.25rem] font-serif font-light text-cream leading-[1.15] mb-6">
                  See EventQuo{" "}
                  <span className="text-accent italic">in Action</span>
                  <br className="hidden md:block" />
                  — Live Demo &amp; Q&amp;A
                </h1>

                <p className="text-cream/70 font-sans text-base md:text-lg leading-relaxed mb-8 max-w-xl">
                  Join us for a hands-on walkthrough of EventQuo's event
                  planning CRM. See how planners are saving 10+ hours a week,
                  ask your questions live, and stick around for a{" "}
                  <strong className="text-accent">special offer</strong> at the
                  end.
                </p>

                {/* Event details */}
                <div className="space-y-4 mb-8">
                  <div className="flex items-center gap-3 text-cream/80">
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                      <Calendar className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <p className="font-sans text-sm font-semibold text-cream">
                        {EVENT_DATE}
                      </p>
                      <p className="font-sans text-xs text-cream/50">
                        Tomorrow — don't miss it!
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-cream/80">
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                      <Clock className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <p className="font-sans text-sm font-semibold text-cream">
                        {EVENT_TIME}
                      </p>
                      <p className="font-sans text-xs text-cream/50">
                        Pacific Standard Time (Vancouver)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-cream/80">
                    <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                      <Video className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <p className="font-sans text-sm font-semibold text-cream">
                        Google Meet
                      </p>
                      <p className="font-sans text-xs text-cream/50">
                        Link provided after registration
                      </p>
                    </div>
                  </div>
                </div>

                {/* What you'll learn */}
                <div className="border-t border-accent/10 pt-8">
                  <h3 className="font-sans text-xs font-semibold tracking-widest uppercase text-accent mb-4">
                    What You'll See
                  </h3>
                  <ul className="space-y-3">
                    {[
                      "Full CRM walkthrough — contacts, events, itineraries",
                      "Automated workflows & email sequences",
                      "Client portal, vendor management & invoicing",
                      "Live Q&A — ask anything about your workflow",
                      "🎁 Special offer for attendees only",
                    ].map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-cream/80 font-sans text-sm"
                      >
                        <CheckCircle className="w-4 h-4 text-accent mt-0.5 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>

              {/* Right – Form (2 cols) */}
              <motion.div
                className="lg:col-span-2"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.15 }}
              >
                {submitted ? (
                  <div className="bg-background rounded-lg p-8 shadow-2xl">
                    <div className="text-center mb-6">
                      <div className="w-16 h-16 rounded-full bg-accent/15 flex items-center justify-center mx-auto mb-4">
                        <CheckCircle className="w-8 h-8 text-accent" />
                      </div>
                      <h3 className="text-xl font-serif font-medium text-foreground mb-2">
                        You're Registered!
                      </h3>
                      <p className="text-muted-foreground font-sans text-sm">
                        Here are your event details:
                      </p>
                    </div>

                    {/* Event info card */}
                    <div className="bg-secondary rounded-lg p-5 mb-6 space-y-3">
                      <div className="flex items-center gap-2 text-sm">
                        <Calendar className="w-4 h-4 text-muted-foreground" />
                        <span className="font-sans text-foreground font-medium">
                          {EVENT_DATE}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <Clock className="w-4 h-4 text-muted-foreground" />
                        <span className="font-sans text-foreground font-medium">
                          {EVENT_TIME}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm">
                        <Video className="w-4 h-4 text-muted-foreground" />
                        <a
                          href={MEET_LINK}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-sans text-foreground font-medium underline underline-offset-2 hover:text-accent transition-colors"
                        >
                          Join Google Meet
                        </a>
                      </div>
                      <p className="text-xs text-muted-foreground font-sans">
                        Or dial: {DIAL_IN}
                      </p>
                    </div>

                    {/* Whitelist email */}
                    <div className="bg-accent/10 rounded-lg p-4 mb-6 flex items-start gap-3">
                      <Mail className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                      <div>
                        <p className="font-sans text-sm font-medium text-foreground mb-1">
                          Mark us as safe!
                        </p>
                        <p className="font-sans text-xs text-muted-foreground">
                          Add{" "}
                          <strong className="text-foreground">
                            hello@eventquo.com
                          </strong>{" "}
                          to your contacts so you never miss updates or
                          reminders.
                        </p>
                      </div>
                    </div>

                    {/* Share section */}
                    <div className="border-t border-border pt-5">
                      <div className="flex items-center gap-2 mb-3">
                        <Users className="w-4 h-4 text-accent" />
                        <p className="font-sans text-sm font-semibold text-foreground">
                          Invite Your Friends!
                        </p>
                      </div>
                      <p className="font-sans text-xs text-muted-foreground mb-4">
                        Know someone who plans events? Share the love — they'll
                        thank you later.
                      </p>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 text-xs"
                          onClick={copyLink}
                        >
                          <Copy className="w-3.5 h-3.5 mr-1.5" />
                          Copy Link
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 text-xs"
                          asChild
                        >
                          <a
                            href={`mailto:?subject=EventQuo Live Demo - Free Webinar&body=${shareText}`}
                          >
                            <Mail className="w-3.5 h-3.5 mr-1.5" />
                            Email
                          </a>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="flex-1 text-xs"
                          asChild
                        >
                          <a
                            href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(REGISTRATION_URL)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Share2 className="w-3.5 h-3.5 mr-1.5" />
                            LinkedIn
                          </a>
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-background rounded-lg p-8 shadow-2xl">
                    <div className="flex items-center gap-2 mb-1">
                      <Gift className="w-5 h-5 text-accent" />
                      <h3 className="text-lg font-serif font-medium text-foreground">
                        Reserve Your Spot
                      </h3>
                    </div>
                    <p className="text-muted-foreground font-sans text-xs mb-6">
                      100% free. Limited spots available.
                    </p>

                    <form onSubmit={handleSubmit} className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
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
                          placeholder="Last name"
                          value={form.last_name}
                          onChange={(e) =>
                            setForm({ ...form, last_name: e.target.value })
                          }
                          maxLength={100}
                        />
                      </div>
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
                      <Input
                        placeholder="Company / Business name (optional)"
                        value={form.company_name}
                        onChange={(e) =>
                          setForm({ ...form, company_name: e.target.value })
                        }
                        maxLength={200}
                      />

                      <Button
                        type="submit"
                        disabled={saving}
                        className="w-full py-3.5 font-sans font-semibold text-xs tracking-widest uppercase bg-accent text-accent-foreground hover:bg-accent/90"
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <ArrowRight className="w-4 h-4 mr-2" />
                        )}
                        Register Free
                      </Button>
                      <p className="text-muted-foreground/60 font-sans text-[10px] text-center">
                        No spam, ever. Unsubscribe anytime.
                      </p>
                    </form>

                    {/* Urgency */}
                    <div className="mt-6 pt-5 border-t border-border">
                      <div className="flex items-center gap-2 text-sm text-foreground font-sans">
                        <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
                        <span className="font-medium">
                          Event starts tomorrow at 11am PST
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground font-sans mt-1">
                        Don't miss out — stick around for a special offer!
                      </p>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-accent/10 py-8">
          <div className="container mx-auto px-6 text-center">
            <p className="font-sans text-xs text-cream/40">
              © {new Date().getFullYear()} EventQuo · Thoughtfully planned.
              Locally curated. Stress-free.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
};

export default WebinarRegistration;
