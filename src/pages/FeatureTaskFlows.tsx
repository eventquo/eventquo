import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  PlayCircle, GitBranch, Octagon, Mail, MessageSquare, Clock,
  RefreshCw, Webhook, BarChart3, Workflow,
} from "lucide-react";
import flowsListImg from "@/assets/screenshot-task-flows-list.png";
import flowDetailImg from "@/assets/screenshot-task-flow-detail.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const triggerFeatures = [
  { icon: PlayCircle, title: "Start Triggers", desc: "Kick off an automation the moment a real-world event occurs — a Contact is Created, a Payment is Received, a Form is Submitted, or an Event status changes to Booked." },
  { icon: GitBranch, title: "Pull / Jump Triggers", desc: "Instantly teleport existing contacts into a new sequence when their situation changes, aborting their current path so they always receive the most relevant messaging." },
  { icon: Octagon, title: "Stop Triggers", desc: "Permanently halt a flow the moment a goal is met — for example, end your \"New Lead\" sequence the second a contact moves to \"Booked,\" preventing any further outreach." },
];

const engagementFeatures = [
  { icon: Mail, title: "Automated Emailing", desc: "Send personalized messages instantly or on a schedule. Use pre-designed templates or write custom copy on the fly to maintain your brand voice." },
  { icon: MessageSquare, title: "SMS & Task Integration", desc: "Automatically generate SMS reminders or Phone Tasks that appear as \"To-Dos\" in your task manager, keeping your team on track." },
  { icon: Clock, title: "Professional Email Throttling", desc: "Maintain a professional cadence with built-in safeguards that ensure users receive no more than one email every twenty-four hours." },
];

const advancedFeatures = [
  { icon: RefreshCw, title: "Dynamic Record Updates", desc: "Automatically update contact fields or apply tags as clients progress through their journey, ensuring your database is always up-to-date." },
  { icon: Webhook, title: "External Power with Webhooks", desc: "For advanced users, fire data directly to external tools like Make or Zapier to connect EventQuo with the rest of your tech stack." },
  { icon: BarChart3, title: "Performance Analytics", desc: "Monitor your active and draft flows from a centralized admin page, allowing you to review performance and edit sequences at any time." },
];

const FeatureTaskFlows = () => (
  <>
    <SEO
      title="Task Flow Automation | EventQuo CRM for Event Planners"
      description="Scale your event business with EventQuo's Task Flow Automation. Automate follow-ups, emails, and workflows with intelligent triggers across contacts, payments, forms, and events."
      path="/features/task-automation-for-event-planners"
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
            Scale Your Business with Ease:{" "}
            <span className="text-accent italic text-gray-500">Task Flow Automation</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            Automate your repetitive sequences so you can keep your focus on your clients while the system handles the background work.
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
            In the world of professional event planning, your time is your most valuable asset. The EventQuo Task Flow Module is designed to take the heavy lifting out of lead generation and business management. This isn't just about sending emails — it's about creating a seamless, automated journey for every contact, vendor, and event in your database.
          </motion.p>
        </div>
      </section>

      {/* Section 1 — Intelligent Triggers + Flows List Screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Smart Triggers</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Intelligent Automation Triggers
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Automation should be precise. EventQuo allows you to trigger sophisticated flows based on real-time actions across your entire business ecosystem.
              </p>
              <div className="space-y-6">
                {triggerFeatures.map((f, i) => (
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
              <img src={flowsListImg} alt="EventQuo Task Flows dashboard showing live and draft automation flows with enrollment stats" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 2 — Multi-Channel Engagement + Flow Detail Screenshot */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
              initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={flowDetailImg} alt="EventQuo Task Flow detail page with trigger configuration, stop conditions, and automated email steps" className="w-full h-auto" loading="lazy" />
            </motion.div>
            <motion.div
              className="order-1 lg:order-2"
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Multi-Channel</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Multi-Channel Engagement
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Reach your audience where they are. Task Flows integrate with your connected communication tools to ensure no lead goes cold.
              </p>
              <div className="space-y-6">
                {engagementFeatures.map((f, i) => (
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

      {/* Section 3 — Advanced Workflow Management */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-4xl">
          <motion.div
            className="text-center mb-14"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Advanced Tools</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-4">
              Advanced Workflow Management
            </h2>
            <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
              As your business grows, EventQuo grows with you, offering advanced tools to keep your records accurate and your data connected.
            </p>
          </motion.div>
          <div className="grid md:grid-cols-3 gap-8">
            {advancedFeatures.map((f, i) => (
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
      <section className="py-20 md:py-28 bg-background">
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
              src="https://www.youtube.com/embed/t_c_KqqF-QU"
              title="EventQuo Task Flow Automation Demo"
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
              Stop Manual Follow-Ups and Start Scaling
            </h2>
            <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
              Join event planners who save hours every week with EventQuo's intelligent automation tools.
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

export default FeatureTaskFlows;
