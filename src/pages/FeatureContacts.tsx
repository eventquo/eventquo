import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Users, Upload, Tags, ShieldCheck, Mail, FileText, Send,
  LayoutDashboard, CheckSquare, CreditCard, MessageCircle,
  BarChart3, Workflow,
} from "lucide-react";
import contactsListImg from "@/assets/feature-contacts-list.png";
import contactsDetailImg from "@/assets/feature-contacts-detail.png";
import emailBuilderImg from "@/assets/feature-email-builder.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const hubFeatures = [
  { icon: Upload, title: "Smart Importing", desc: "Seamlessly transition your existing data with CSV drag-and-drop tools." },
  { icon: Tags, title: "Intelligent Organization", desc: "Categorize contacts with custom tags and color-coded statuses—such as \"Lead,\" \"In Agreement,\" or \"Booked\"—to instantly see where every client stands." },
  { icon: ShieldCheck, title: "Duplicate Protection", desc: "Maintain a clean database with automatic flags that detect duplicate records during entry, ensuring your data stays accurate." },
];

const commFeatures = [
  { icon: Mail, title: "Integrated Email Logging", desc: "Send and log emails through your local client so you have a permanent, searchable history of every conversation." },
  { icon: FileText, title: "Dynamic Templates", desc: "Use \"Tokens\" to automatically personalize messages with a client's name, and save your best outreach as templates for one-click sending." },
  { icon: Send, title: "Bulk Outreach", desc: "Send mass updates or newsletters via BCC to your entire contact list while keeping every recipient's information private." },
];

const portalFeatures = [
  { icon: CheckSquare, title: "Task Management", desc: "Clients can view their to-do lists and complete shared forms in real-time." },
  { icon: CreditCard, title: "Secure Payments", desc: "Allow clients to view invoices, manage agreements, and keep a card on file for seamless, automated billing." },
  { icon: MessageCircle, title: "Direct Messaging", desc: "Open a dedicated channel for clients to communicate directly with their planner, keeping all event-related talk in one secure place." },
];

const insightFeatures = [
  { icon: BarChart3, title: "Customizable Data Views", desc: "Tailor your dashboard to show lead sources, locations, or creation dates so you can focus on the leads that matter most." },
  { icon: Workflow, title: "Workflow Automation", desc: "Link contacts to specific \"Task Flows\" to ensure no follow-up ever falls through the cracks." },
];

const FeatureContacts = () => (
  <>
    <SEO
      title="Contacts Module | EventQuo CRM for Event Planners"
      description="Master your relationships with EventQuo's Contacts Module. Track leads, automate outreach, offer a branded client portal, and gain insights to grow your event business."
      path="/features/contact-management-for-event-planners"
    />
    <Navbar />
    <main>
      {/* Hero */}
      <section className="relative min-h-[55vh] flex items-center justify-center overflow-hidden bg-primary">
        <div className="relative z-10 container mx-auto px-6 text-center py-28 md:py-36">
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
            Master Your Relationships:{" "}
            <span className="text-accent italic text-gray-500">The Contacts Module</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            More than a digital address book — a comprehensive relationship management system designed to eliminate disconnected third-party apps.
          </motion.p>
          <motion.div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to="/book-demo-event-planner-crm"
              className="px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
            >
              Book Your Demo
            </Link>
            <Link
              to="/auth?tab=signup"
              className="px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
            >
              Start Free Trial
            </Link>
          </motion.div>
        </div>
      </section>

      {/* Intro paragraph */}
      <section className="py-16 md:py-20 bg-background">
        <div className="container mx-auto px-6 max-w-3xl text-center">
          <motion.p
            className="text-muted-foreground font-sans text-base md:text-lg leading-relaxed"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            From the first inquiry to the final invoice, the EventQuo Contacts Module ensures every detail is captured, organized, and actionable.
          </motion.p>
        </div>
      </section>

      {/* Section 1 — Central Hub + Screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Your Entire Network</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                One Central Hub for Your Entire Network
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Whether you are tracking a fresh lead or managing a long-term partner, our interface gives you a high-level view of your business health at a glance.
              </p>
              <div className="space-y-6">
                {hubFeatures.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="flex gap-4"
                    initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-full bg-accent/10 flex items-center justify-center">
                      <f.icon className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-foreground mb-1">{f.title}</h3>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border"
              initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={contactsListImg} alt="EventQuo contacts list showing leads, booked clients, and portal access stats" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 2 — Communication + Email Builder screenshot */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
              initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={emailBuilderImg} alt="EventQuo drag-and-drop email builder with customizable templates" className="w-full h-auto" loading="lazy" />
            </motion.div>
            <motion.div
              className="order-1 lg:order-2"
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Built-In Communication</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Communication That Saves You Hours
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Stop jumping between your CRM and your inbox. EventQuo brings professional communication directly into your workflow.
              </p>
              <div className="space-y-6">
                {commFeatures.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="flex gap-4"
                    initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-full bg-accent/10 flex items-center justify-center">
                      <f.icon className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-foreground mb-1">{f.title}</h3>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 3 — Client Portal + Contact Detail screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Client Experience</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                The Client Portal Experience
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Elevate your brand by providing your clients with a professional, self-service dashboard. Once granted access, your clients can manage their own event journey.
              </p>
              <div className="space-y-6">
                {portalFeatures.map((f, i) => (
                  <motion.div
                    key={f.title}
                    className="flex gap-4"
                    initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
                  >
                    <div className="w-10 h-10 shrink-0 rounded-full bg-accent/10 flex items-center justify-center">
                      <f.icon className="w-5 h-5 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-lg text-foreground mb-1">{f.title}</h3>
                      <p className="text-sm font-sans text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border"
              initial={{ opacity: 0, x: 30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={contactsDetailImg} alt="EventQuo contact detail page with notes, tags, tasks, and task flow enrollment" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 4 — Insights */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-4xl">
          <motion.div
            className="text-center mb-14"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Grow Smarter</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-4">
              Insights to Grow Your Business
            </h2>
            <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
              Stop guessing where your best business comes from. Use our advanced sorting and grouping to identify your most profitable marketing channels.
            </p>
          </motion.div>
          <div className="grid md:grid-cols-2 gap-8">
            {insightFeatures.map((f, i) => (
              <motion.div
                key={f.title}
                className="bg-card border border-border rounded-sm p-8"
                initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}
              >
                <div className="w-12 h-12 mb-5 rounded-full bg-accent/10 flex items-center justify-center">
                  <f.icon className="w-5 h-5 text-accent" />
                </div>
                <h3 className="font-serif text-xl text-foreground mb-3">{f.title}</h3>
                <p className="font-sans text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Video — See It in Action */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-4xl text-center">
          <motion.p
            className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            See It in Action
          </motion.p>
          <motion.h2
            className="text-3xl md:text-4xl font-serif font-light text-foreground mb-10"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={1} variants={fadeUp}
          >
            Watch How It Works
          </motion.h2>
          <motion.div
            className="relative w-full rounded-lg overflow-hidden shadow-2xl border border-border"
            style={{ paddingBottom: "56.25%" }}
            initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
          >
            <iframe
              className="absolute inset-0 w-full h-full"
              src="https://www.youtube.com/embed/ZbeiZQIv0fA"
              title="EventQuo Contacts Module Demo"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </motion.div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-primary text-center">
        <div className="container mx-auto px-6">
          <motion.div
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Transform How You Manage Contacts?
            </h2>
            <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
              Join event planners who save hours every week with EventQuo's relationship management tools.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/auth?tab=signup"
                className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Your Free Trial
              </Link>
              <Link
                to="/book-demo-event-planner-crm"
                className="inline-block px-10 py-4 border border-primary-foreground/30 text-primary-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-primary-foreground/10 transition-colors"
              >
                Book Your Demo
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </main>
    <Footer />
  </>
);

export default FeatureContacts;