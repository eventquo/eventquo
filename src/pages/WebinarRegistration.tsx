import { useState, useEffect } from "react";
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
  AlertTriangle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { logFormAttempt } from "@/lib/logFormAttempt";
import logoWhite from "@/assets/logo-eventquo-white.png";

// Same images used on the About page
import screenshotDashboard from "@/assets/screenshot-admin-dashboard.png";
import screenshotClientPortal from "@/assets/screenshot-client-portal.png";
import screenshotAdminEvent from "@/assets/screenshot-admin-event.png";
import screenshotContacts from "@/assets/screenshot-contacts.png";
import screenshotEvents from "@/assets/screenshot-events.png";
import screenshotFloorPlan from "@/assets/screenshot-floor-plan.png";

// Compute next Friday at 11 AM PST from now
function getNextFriday(): Date {
  const now = new Date();
  // Work in UTC-8 (PST)
  const pstOffset = -8 * 60;
  const localOffset = now.getTimezoneOffset();
  const pstNow = new Date(now.getTime() + (localOffset + pstOffset) * 60000);

  const day = pstNow.getDay(); // 0=Sun, 5=Fri
  let daysUntilFriday = (5 - day + 7) % 7;

  // If it's Friday but past 12:00 PM PST (event ended), roll to next Friday
  if (daysUntilFriday === 0 && pstNow.getHours() >= 12) {
    daysUntilFriday = 7;
  }
  // If daysUntilFriday is 0 it means it's Friday before noon — keep today
  if (daysUntilFriday === 0) daysUntilFriday = 0;

  const nextFri = new Date(pstNow);
  nextFri.setDate(nextFri.getDate() + daysUntilFriday);
  nextFri.setHours(11, 0, 0, 0);
  return nextFri;
}

function formatEventDate(d: Date): string {
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function getDaysUntilEvent(d: Date): number {
  const now = new Date();
  const pstOffset = -8 * 60;
  const localOffset = now.getTimezoneOffset();
  const pstNow = new Date(now.getTime() + (localOffset + pstOffset) * 60000);
  const diff = d.getTime() - pstNow.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

const EVENT_TIME = "11:00 AM – 12:00 PM PST";
const REGISTRATION_URL = "https://eventquo.lovable.app/webinar";
const MAX_SPOTS = 50;

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, delay: i * 0.15 },
  }),
};

const WebinarRegistration = () => {
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    company_name: "",
  });
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [spotsRemaining, setSpotsRemaining] = useState<number | null>(null);

  const nextFriday = getNextFriday();
  const eventDateStr = formatEventDate(nextFriday);
  const daysUntil = getDaysUntilEvent(nextFriday);
  const urgencyLabel = daysUntil === 0 ? "Today!" : daysUntil === 1 ? "Tomorrow!" : `In ${daysUntil} days`;

  useEffect(() => {
    const fetchSpots = async () => {
      const { count, error } = await (supabase
        .from("contact_tags" as any)
        .select("*", { count: "exact", head: true })
        .eq("tag_id", "webinar-registrant") as any);
      if (error || count === null) {
        setSpotsRemaining(MAX_SPOTS - 12);
      } else {
        setSpotsRemaining(Math.max(0, MAX_SPOTS - (count as number)));
      }
    };
    fetchSpots();
  }, [submitted]);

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
      if (spotsRemaining !== null) setSpotsRemaining(Math.max(0, spotsRemaining - 1));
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

  const spotsColor =
    spotsRemaining !== null && spotsRemaining <= 10
      ? "text-destructive"
      : "text-accent";

  return (
    <>
      <Helmet>
        <title>EventQuo Live Demo – Free Webinar Registration</title>
        <meta
          name="description"
          content={`Join the EventQuo Live Demo webinar every Friday at 11 AM PST. See the CRM in action, ask questions live, and get a special offer.`}
        />
      </Helmet>

      <div className="min-h-screen bg-primary">
        {/* Sticky demo banner */}
        <div className="bg-accent text-accent-foreground">
          <div className="container mx-auto px-6 py-2.5 flex items-center justify-center gap-3 text-center">
            <Calendar className="w-4 h-4 shrink-0" />
            <p className="font-sans text-xs sm:text-sm font-semibold">
              Next Live Demo: <span className="underline underline-offset-2">{eventDateStr}</span> at 11:00 AM PST — {daysUntil === 0 ? "Happening today!" : `${daysUntil} day${daysUntil !== 1 ? "s" : ""} away`}
            </p>
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1 rounded-full bg-accent-foreground/15 hover:bg-accent-foreground/25 text-[10px] font-semibold tracking-widest uppercase transition-colors"
            >
              Register Free <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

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
          <div className="relative z-10 container mx-auto px-6 py-16 md:py-24">
            <div className="max-w-5xl mx-auto grid lg:grid-cols-5 gap-12 lg:gap-16 items-start">
              {/* Left – Copy (3 cols) */}
              <motion.div
                className="lg:col-span-3"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
              >
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/15 mb-6">
                  <Video className="w-4 h-4 text-accent" />
                  <span className="text-accent font-sans text-xs font-semibold tracking-widest uppercase">
                    Free Live Event
                  </span>
                </div>

                <h1 className="text-4xl md:text-5xl lg:text-[3.25rem] font-serif font-light text-cream leading-[1.15] mb-6">
                  See EventQuo{" "}
                  <span className="text-accent italic text-gray-500">in Action</span>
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

                {/* Spots remaining */}
                {spotsRemaining !== null && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-lg bg-accent/10 border border-accent/20 mb-8"
                  >
                    <AlertTriangle className={`w-4 h-4 ${spotsColor}`} />
                    <span className="font-sans text-sm text-cream">
                      Only{" "}
                      <strong className={`text-lg font-bold ${spotsColor}`}>
                        {spotsRemaining}
                      </strong>{" "}
                      of {MAX_SPOTS} spots remaining
                    </span>
                  </motion.div>
                )}

                {/* Event details */}
                <div className="space-y-4 mb-8">
                  {[
                    { icon: Calendar, label: eventDateStr, sub: `${urgencyLabel}` },
                    { icon: Clock, label: EVENT_TIME, sub: "Pacific Standard Time (Vancouver)" },
                    { icon: Video, label: "Google Meet", sub: "Link provided after registration" },
                  ].map((d) => (
                    <div key={d.label} className="flex items-center gap-3 text-cream/80">
                      <div className="w-10 h-10 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                        <d.icon className="w-5 h-5 text-accent" />
                      </div>
                      <div>
                        <p className="font-sans text-sm font-semibold text-cream">{d.label}</p>
                        <p className="font-sans text-xs text-cream/50">{d.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* What you'll see */}
                <div className="border-t border-accent/10 pt-8">
                  <h3 className="font-sans text-xs font-semibold tracking-widest uppercase text-accent mb-4">
                    What You'll See
                  </h3>
                  <ul className="space-y-3">
                    {[
                      "Full CRM walkthrough — contacts, events, itineraries",
                      "Floor Plan Designer — to-scale seating & venue layouts",
                      "Day Planner — drag & drop timeline for your event day",
                      "Client Portal — what your clients see & interact with",
                      "Automated workflows & email sequences",
                      "Vendor management, invoicing & payments",
                      "Live Q&A — ask anything about your workflow",
                      "🎁 Special offer for attendees only",
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-cream/80 font-sans text-sm">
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
                      <h3 className="text-xl font-serif font-medium text-foreground mb-2">Registration Received!</h3>
                      <p className="text-muted-foreground font-sans text-sm leading-relaxed">
                        You're all set for the demo on <strong className="text-foreground">{eventDateStr}</strong> at <strong className="text-foreground">{EVENT_TIME}</strong>.
                      </p>
                    </div>
                    <div className="bg-accent/10 rounded-lg p-5 mb-6 flex items-start gap-3">
                      <Mail className="w-5 h-5 text-accent mt-0.5 shrink-0" />
                      <div>
                        <p className="font-sans text-sm font-medium text-foreground mb-1">Check your inbox!</p>
                        <p className="font-sans text-xs text-muted-foreground leading-relaxed">
                          You will receive a login link <strong className="text-foreground">24 hours before the event</strong>. Add <strong className="text-foreground">hello@eventquo.com</strong> to your contacts so it doesn't land in spam.
                        </p>
                      </div>
                    </div>
                    <div className="border-t border-border pt-5">
                      <div className="flex items-center gap-2 mb-3">
                        <Users className="w-4 h-4 text-accent" />
                        <p className="font-sans text-sm font-semibold text-foreground">Invite Your Friends!</p>
                      </div>
                      <p className="font-sans text-xs text-muted-foreground mb-4">
                        Know someone who plans events? Share the love — they'll thank you later.
                      </p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={copyLink}>
                          <Copy className="w-3.5 h-3.5 mr-1.5" /> Copy Link
                        </Button>
                        <Button variant="outline" size="sm" className="flex-1 text-xs" asChild>
                          <a href={`mailto:?subject=EventQuo Live Demo - Free Webinar&body=${shareText}`}>
                            <Mail className="w-3.5 h-3.5 mr-1.5" /> Email
                          </a>
                        </Button>
                        <Button variant="outline" size="sm" className="flex-1 text-xs" asChild>
                          <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(REGISTRATION_URL)}`} target="_blank" rel="noopener noreferrer">
                            <Share2 className="w-3.5 h-3.5 mr-1.5" /> LinkedIn
                          </a>
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="bg-background rounded-lg p-8 shadow-2xl">
                    <div className="flex items-center gap-2 mb-1">
                      <Gift className="w-5 h-5 text-accent" />
                      <h3 className="text-lg font-serif font-medium text-foreground">Reserve Your Spot</h3>
                    </div>
                    <p className="text-muted-foreground font-sans text-xs mb-2">
                      100% free. Limited to {MAX_SPOTS} attendees.
                    </p>
                    {spotsRemaining !== null && (
                      <div className="mb-5">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-sans text-xs text-muted-foreground">Spots claimed</span>
                          <span className={`font-sans text-xs font-bold ${spotsColor}`}>{spotsRemaining} left</span>
                        </div>
                        <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
                          <motion.div
                            className="h-full bg-accent rounded-full"
                            initial={{ width: 0 }}
                            animate={{ width: `${((MAX_SPOTS - spotsRemaining) / MAX_SPOTS) * 100}%` }}
                            transition={{ duration: 1, delay: 0.3 }}
                          />
                        </div>
                      </div>
                    )}
                    <form onSubmit={handleSubmit} className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <Input placeholder="First name *" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} maxLength={100} />
                        <Input placeholder="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} maxLength={100} />
                      </div>
                      <Input type="email" placeholder="Email address *" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} maxLength={255} />
                      <Input placeholder="Company / Business name (optional)" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} maxLength={200} />
                      <Button
                        type="submit"
                        disabled={saving || (spotsRemaining !== null && spotsRemaining <= 0)}
                        className="w-full py-3.5 font-sans font-semibold text-xs tracking-widest uppercase bg-accent text-accent-foreground hover:bg-accent/90"
                      >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <ArrowRight className="w-4 h-4 mr-2" />}
                        {spotsRemaining !== null && spotsRemaining <= 0 ? "Sold Out" : "Register Free"}
                      </Button>
                      <p className="text-muted-foreground/60 font-sans text-[10px] text-center">No spam, ever. Unsubscribe anytime.</p>
                    </form>
                    <div className="mt-6 pt-5 border-t border-border">
                      <div className="flex items-center gap-2 text-sm text-foreground font-sans">
                        <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
                        <span className="font-medium">Next demo: {eventDateStr} at 11am PST</span>
                      </div>
                      <p className="text-xs text-muted-foreground font-sans mt-1">Don't miss out — stick around for a special offer!</p>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>
          </div>
        </section>

        {/* ── Feature sections (About-page style) ── */}

        {/* Dashboard */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <motion.div className="text-center mb-14" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Your Command Center</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">Everything You Need, One Dashboard</h2>
              <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
                Track revenue, monitor your contact pipeline, view upcoming events, and manage your entire business at a glance.
              </p>
            </motion.div>
            <motion.div className="rounded-lg overflow-hidden shadow-2xl border border-border" initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
              <img src={screenshotDashboard} alt="EventQuo admin dashboard" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </section>

        {/* Event Detail */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Event Management</p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">Build Beautiful Itineraries</h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  Create detailed day-of timelines with time blocks, assign vendors, manage budgets, upload files, and send agreements — all from one event page.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Toggle events live so your clients see their polished itinerary in real-time on their branded portal.
                </p>
              </motion.div>
              <motion.div className="rounded-lg overflow-hidden shadow-2xl border border-border" initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
                <img src={screenshotAdminEvent} alt="EventQuo event detail page" className="w-full h-auto" loading="lazy" />
              </motion.div>
            </div>
          </div>
        </section>

        {/* Floor Plan Designer */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <motion.div className="text-center mb-14" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Visual Seating Designer</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">Design Floor Plans to Scale</h2>
              <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
                Drag and drop tables, structural elements, and décor onto a to-scale canvas. Upload venue blueprints, assign guests to seats, and export high-res layouts for your team.
              </p>
            </motion.div>
            <motion.div className="rounded-lg overflow-hidden shadow-2xl border border-border" initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
              <img src={screenshotFloorPlan} alt="EventQuo visual floor plan and seating chart designer" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </section>

        {/* Events Calendar */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1" initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
                <img src={screenshotEvents} alt="EventQuo events calendar" className="w-full h-auto" loading="lazy" />
              </motion.div>
              <motion.div className="order-1 lg:order-2" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Event Calendar</p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">See Your Schedule at a Glance</h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  View all your events on a color-coded calendar with multi-month visibility. Filter by event type, search instantly, and block off unavailable dates.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Upcoming and recent events are listed below the calendar with status badges, contacts, and locations — so you always know what's next.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Client Portal */}
        <section className="py-20 md:py-28 bg-muted">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1" initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
                <img src={screenshotClientPortal} alt="EventQuo client portal" className="w-full h-auto" loading="lazy" />
              </motion.div>
              <motion.div className="order-1 lg:order-2" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Client Experience</p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">A Portal Your Clients Will Love</h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  Your clients get their own branded portal where they can view their itinerary, see vendor contacts, download documents, sign agreements, and complete forms.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  No more back-and-forth emails. Everything they need is in one beautiful, easy-to-navigate place.
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Contacts */}
        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-6 max-w-6xl">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
                <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Contact Management</p>
                <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">Your Contacts, Organized</h2>
                <p className="text-muted-foreground font-sans leading-relaxed mb-4">
                  Track every lead, booked client, and past customer in a powerful, filterable table. See contact details, source, type, and company at a glance.
                </p>
                <p className="text-muted-foreground font-sans leading-relaxed">
                  Sort, group, and filter your pipeline — then take action with bulk emails, tags, and one-click portal invites.
                </p>
              </motion.div>
              <motion.div className="rounded-lg overflow-hidden shadow-2xl border border-border" initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}>
                <img src={screenshotContacts} alt="EventQuo contacts page" className="w-full h-auto" loading="lazy" />
              </motion.div>
            </div>
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="py-20 bg-primary text-center border-t border-accent/10">
          <div className="container mx-auto px-6">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-cream mb-4">
                Ready to See It All Live?
              </h2>
              <p className="text-cream/60 font-sans tracking-wide max-w-xl mx-auto mb-4">
                Register for the free demo and stick around for a special offer at the end.
              </p>
              {spotsRemaining !== null && (
                <p className={`font-sans text-sm font-bold mb-6 ${spotsColor}`}>
                  {spotsRemaining} of {MAX_SPOTS} spots remaining
                </p>
              )}
              <Button
                className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase hover:bg-accent/90"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              >
                <ArrowRight className="w-4 h-4 mr-2" />
                Register Now — It's Free
              </Button>
            </motion.div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-accent/10 py-8">
          <div className="container mx-auto px-6 text-center">
            <p className="font-sans text-xs text-cream/40">
              © {new Date().getFullYear()} EventQuo · Thoughtfully planned. Locally curated. Stress-free.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
};

export default WebinarRegistration;
