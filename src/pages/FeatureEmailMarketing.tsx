import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { ROUTES } from "@/lib/routes";
import { motion } from "framer-motion";
import {
  Mail, Palette, GripVertical, Columns2, Type, Image,
  MousePointerClick, Eye, FileText, MessageSquare, Send,
  Layers, Tag, FolderOpen,
} from "lucide-react";
import templatesImg from "@/assets/feature-email-templates.png";
import builderImg from "@/assets/feature-email-builder.png";
import plainTextImg from "@/assets/feature-plain-text-editor.png";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const builderFeatures = [
  { icon: GripVertical, title: "Drag-and-Drop Blocks", desc: "Place headings, text, images, buttons, dividers, logos, social links, and signatures — simply drag from the palette onto your canvas." },
  { icon: Columns2, title: "Multi-Column Layouts", desc: "Choose 1-, 2-, or 3-column rows to create sophisticated, magazine-style layouts that look great on every screen." },
  { icon: Palette, title: "Global Styling", desc: "Set your background, content width, border radius, and font family once — every block inherits your brand automatically." },
];

const templateFeatures = [
  { icon: FileText, title: "Plain Text & Branded", desc: "Choose between a rich text editor for quick, clean messages or the full drag-and-drop builder for pixel-perfect branded emails." },
  { icon: FolderOpen, title: "Category Organization", desc: "Group templates into color-coded categories — Marketing, Cold Emails, Follow-Ups — for instant retrieval when you need them." },
  { icon: Tag, title: "Token Personalization", desc: "Insert dynamic tokens like {{first_name}}, {{company_name}}, or {{event_date}} to personalize every email at scale." },
];

const channelFeatures = [
  { icon: Mail, title: "Email Templates", desc: "Full HTML email support with subject lines, rich formatting, and embedded images — ready to send through your connected inbox." },
  { icon: MessageSquare, title: "SMS Templates", desc: "Write concise text-only templates optimized for SMS delivery. HTML is automatically stripped for clean mobile messages." },
  { icon: Send, title: "Social DM Templates", desc: "Craft Instagram, Facebook, and LinkedIn direct message templates with the same token system for consistent outreach." },
];

const advancedFeatures = [
  { icon: Eye, title: "Live Preview", desc: "Toggle between edit and preview mode to see exactly how your branded email will render before you hit send." },
  { icon: Image, title: "Image & Logo Blocks", desc: "Upload images, add your logo, and control sizing and alignment — all within the visual builder, no HTML required." },
  { icon: Layers, title: "Signature Blocks", desc: "Create reusable email signatures with your name, title, company, and social links — consistent branding on every message." },
];

const FeatureEmailMarketing = () => (
  <>
    <SEO
      title="Email Marketing & Template Builder | EventQuo CRM"
      description="Build branded email campaigns with EventQuo's drag-and-drop email builder. Create templates for email, SMS, and social DMs with token personalization and multi-channel support."
      path="/features/email-marketing-template-builder-for-events"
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
            Email Marketing,{" "}
            <span className="text-accent italic text-gray-500">Beautifully Built</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            From quick outreach to fully branded campaigns — design, personalize, and send stunning emails across every channel, all from one place.
          </motion.p>
          <motion.div
            className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.7 }}
          >
            <Link
              to={ROUTES.demo}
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

      {/* Intro */}
      <section className="py-16 md:py-20 bg-background">
        <div className="container mx-auto px-6 max-w-3xl text-center">
          <motion.p
            className="text-muted-foreground font-sans text-base md:text-lg leading-relaxed"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            EventQuo's Message Templates give you two powerful creation modes — a rich text editor for fast, clean emails and a professional drag-and-drop builder for fully branded campaigns. Personalize every message with dynamic tokens and manage templates across Email, SMS, and Social DMs.
          </motion.p>
        </div>
      </section>

      {/* Section 1 — Template Library + Screenshot */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Template Library</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Every Template, Organized
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Build a library of branded and plain text templates, organized by category and channel — ready to deploy the moment you need them.
              </p>
              <div className="space-y-6">
                {templateFeatures.map((f, i) => (
                  <motion.div key={f.title} className="flex gap-4" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}>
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
              <img src={templatesImg} alt="EventQuo email template library showing branded and plain text templates organized by category" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 2 — Drag-and-Drop Builder + Screenshot */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div
              className="rounded-lg overflow-hidden shadow-2xl border border-border order-2 lg:order-1"
              initial={{ opacity: 0, x: -30 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.8 }}
            >
              <img src={builderImg} alt="EventQuo drag-and-drop email builder with content blocks, multi-column layouts, and live preview" className="w-full h-auto" loading="lazy" />
            </motion.div>
            <motion.div className="order-1 lg:order-2" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Drag-and-Drop Builder</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                Design Without Limits
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                A visual email builder that rivals dedicated marketing platforms — drag content blocks onto a canvas, style them globally, and preview your design in real time.
              </p>
              <div className="space-y-6">
                {builderFeatures.map((f, i) => (
                  <motion.div key={f.title} className="flex gap-4" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}>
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

      {/* Section 3 — Plain Text + Multi-Channel */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Multi-Channel Messaging</p>
              <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-6">
                One System, Every Channel
              </h2>
              <p className="text-muted-foreground font-sans leading-relaxed mb-8">
                Create templates for Email, SMS, and Social DMs from the same editor. Switch channels with a single dropdown — your tokens and formatting adapt automatically.
              </p>
              <div className="space-y-6">
                {channelFeatures.map((f, i) => (
                  <motion.div key={f.title} className="flex gap-4" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={i + 1} variants={fadeUp}>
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
              <img src={plainTextImg} alt="EventQuo plain text email editor with rich formatting toolbar and token personalization" className="w-full h-auto" loading="lazy" />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Section 4 — Advanced Features */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-4xl">
          <motion.div className="text-center mb-14" initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Advanced Capabilities</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground mb-4">
              Built for Professionals
            </h2>
            <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
              Every detail is designed to help event planners create professional communications faster — from live preview to reusable signatures.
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

      {/* CTA */}
      <section className="py-20 bg-primary text-center">
        <div className="container mx-auto px-6">
          <motion.div initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Elevate Your Client Communication?
            </h2>
            <p className="text-primary-foreground/60 font-sans tracking-wide max-w-xl mx-auto mb-8">
              Join event planners who save hours on email marketing with EventQuo's powerful template builder.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                to="/auth?tab=signup"
                className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-accent/90 transition-colors"
              >
                Start Your Free Trial
              </Link>
              <Link
                to={ROUTES.demo}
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

export default FeatureEmailMarketing;
