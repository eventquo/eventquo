import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Smartphone, Download, Wifi, WifiOff, Bell, LayoutDashboard,
  Users, CheckSquare, Receipt, Menu, Fingerprint, RefreshCw,
} from "lucide-react";
import dashboardImg from "@/assets/feature-mobile-dashboard.png";
import contactsImg from "@/assets/feature-mobile-contacts.png";
import navigationImg from "@/assets/feature-mobile-navigation.png";
import todosImg from "@/assets/feature-mobile-todos.png";
import accountingImg from "@/assets/feature-mobile-accounting.png";
import contactDetailImg from "@/assets/feature-mobile-contact-detail.png";
import { ROUTES } from "@/lib/routes";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const pwaFeatures = [
  { icon: Download, title: "Install to Home Screen", desc: "Add EventQuo to your phone's home screen with one tap — no app store required. It looks and feels like a native app." },
  { icon: WifiOff, title: "Works Offline", desc: "Keep working even without internet. Your data syncs automatically when you're back online." },
  { icon: Bell, title: "Push Notifications", desc: "Get real-time alerts for new leads, payments, task reminders, and client messages — just like a native app." },
  { icon: RefreshCw, title: "Auto Updates", desc: "Always on the latest version. Updates are instant — no manual downloads or app store approvals." },
];

const mobileFeatures = [
  { icon: LayoutDashboard, title: "Full Dashboard", desc: "Your complete dashboard with earnings charts, stat cards, and usage metrics — optimized for any screen size." },
  { icon: Users, title: "Contact Management", desc: "Browse, search, filter, and manage all your contacts on the go. Full pipeline visibility with responsive cards." },
  { icon: CheckSquare, title: "Task Management", desc: "Stay on top of overdue and active tasks with mobile-optimized lists, quick-complete actions, and priority badges." },
  { icon: Receipt, title: "Invoicing & Accounting", desc: "Create invoices, mark payments, and review financials from your phone — the complete accounting suite, pocket-sized." },
  { icon: Menu, title: "Quick Navigation", desc: "A bottom navigation bar and full-screen menu give you instant access to every module — Dashboard, Contacts, Vendors, Events, and more." },
  { icon: Fingerprint, title: "Secure Access", desc: "Full authentication with biometric support on compatible devices. Your data stays protected wherever you work." },
];

const screenshots = [
  { img: dashboardImg, alt: "EventQuo Mobile Dashboard", caption: "Full dashboard with earnings, stats, and usage — all on your phone." },
  { img: contactsImg, alt: "EventQuo Mobile Contacts", caption: "Search, filter, and manage contacts with responsive stat cards." },
  { img: contactDetailImg, alt: "EventQuo Mobile Contact Detail", caption: "Complete contact profiles with pipeline, tags, and communication tools." },
  { img: todosImg, alt: "EventQuo Mobile Task Management", caption: "Track active, overdue, and completed tasks with quick-complete actions." },
  { img: accountingImg, alt: "EventQuo Mobile Accounting", caption: "Full invoicing and payment tracking in a mobile-friendly layout." },
  { img: navigationImg, alt: "EventQuo Mobile Navigation", caption: "Quick access to every module through the bottom bar and full-screen menu." },
];

const FeatureMobileApp = () => (
  <>
    <SEO
      title="Mobile App & PWA | EventQuo — Run Your Event Business from Your Phone"
      description="EventQuo works as a full mobile app you can install from your browser. Manage contacts, invoices, tasks, and events on the go with push notifications and offline support."
      path="/features/mobile-app-pwa-for-event-planners"
    />
    <Navbar />
    <main>
      {/* Hero */}
      <section className="relative min-h-[60vh] flex items-center justify-center overflow-hidden bg-primary">
        <div className="relative z-10 container mx-auto px-6 text-center py-24 md:py-32">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}
          >
            Feature Spotlight
          </motion.p>
          <motion.h1
            className="text-4xl md:text-6xl font-serif font-light text-primary-foreground tracking-wide leading-tight max-w-4xl mx-auto"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2 }}
          >
            Your CRM,{" "}
            <span className="text-accent italic text-gray-500">In Your Pocket</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            Install EventQuo on your phone — no app store needed. Full mobile experience with push notifications, offline access, and every feature at your fingertips.
          </motion.p>
          <motion.div
            className="mt-10"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to={ROUTES.demo}
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Phone Screenshots Gallery */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Mobile Experience</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Every Screen, Optimized for Mobile
            </h2>
          </motion.div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-6 md:gap-8 max-w-4xl mx-auto">
            {screenshots.map((s, idx) => (
              <motion.div
                key={s.alt}
                className="space-y-3"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={idx + 1} variants={fadeUp}
              >
                <div className="rounded-2xl overflow-hidden shadow-xl border border-border bg-card">
                  <img src={s.img} alt={s.alt} className="w-full" loading="lazy" />
                </div>
                <p className="text-center text-xs text-muted-foreground font-sans">{s.caption}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* PWA Features */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Progressive Web App</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              App-Like Experience, No App Store
            </h2>
            <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
              EventQuo is a Progressive Web App — install it directly from your browser and get instant access with push notifications, offline support, and automatic updates.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {pwaFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
              >
                <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center mb-4">
                  <f.icon className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-serif text-lg text-foreground mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground font-sans leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Mobile Features */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Full Feature Set</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Everything You Need, On the Go
            </h2>
            <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
              No compromises — every core module is fully functional on mobile with responsive layouts built for touch.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {mobileFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                className="bg-card border border-border rounded-lg p-6 hover:shadow-lg transition-shadow"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
              >
                <div className="w-10 h-10 rounded-full bg-accent/10 flex items-center justify-center mb-4">
                  <f.icon className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-serif text-lg text-foreground mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground font-sans leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How to Install */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-3xl">
          <motion.div
            className="text-center mb-12"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Get Started</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Install in 3 Simple Steps
            </h2>
          </motion.div>
          <div className="space-y-6">
            {[
              { step: "1", title: "Open EventQuo in Your Browser", desc: "Visit EventQuo on Safari (iPhone) or Chrome (Android) and log into your account." },
              { step: "2", title: "Tap 'Add to Home Screen'", desc: "On iPhone: tap the Share button → 'Add to Home Screen'. On Android: tap the menu → 'Install app'." },
              { step: "3", title: "Launch Like Any App", desc: "EventQuo now appears on your home screen. Tap it to launch a full-screen, app-like experience." },
            ].map((s, i) => (
              <motion.div
                key={s.step}
                className="flex gap-5 items-start bg-card border border-border rounded-lg p-6"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
              >
                <div className="w-10 h-10 rounded-full bg-accent flex items-center justify-center flex-shrink-0">
                  <span className="text-accent-foreground font-sans font-bold text-sm">{s.step}</span>
                </div>
                <div>
                  <h3 className="font-serif text-lg text-foreground mb-1">{s.title}</h3>
                  <p className="text-sm text-muted-foreground font-sans leading-relaxed">{s.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary">
        <div className="container mx-auto px-6 text-center">
          <motion.div
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Run Your Business from Your Phone?
            </h2>
            <p className="text-primary-foreground/70 font-sans max-w-xl mx-auto mb-8">
              Install EventQuo today and manage your entire event planning business — anywhere, anytime.
            </p>
            <Link
              to={ROUTES.demo}
              className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
          </motion.div>
        </div>
      </section>
    </main>
    <Footer />
  </>
);

export default FeatureMobileApp;
