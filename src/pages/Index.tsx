import { Helmet } from "react-helmet-async";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CalendarCheck, Users, CreditCard, BarChart3, Shield, Zap, CheckCircle2 } from "lucide-react";

const features = [
  { icon: CalendarCheck, title: "Event Management", desc: "Create, organize, and track every detail of your events from start to finish." },
  { icon: Users, title: "Client Portal", desc: "Give your clients a branded portal to view their event details, files, and updates." },
  { icon: CreditCard, title: "Invoicing & Payments", desc: "Send invoices, track payments, and manage billing — all in one place." },
  { icon: BarChart3, title: "Dashboard Analytics", desc: "See your revenue, pipeline, and event status at a glance." },
  { icon: Shield, title: "Vendor Management", desc: "Keep your vendor contacts, communications, and files organized." },
  { icon: Zap, title: "Real-Time Chat", desc: "Communicate with clients directly through built-in messaging." },
];

const tiers = [
  { name: "Package One", price: "$9.95", period: "/mo", features: ["Up to 5 active events", "50 contacts", "Basic itinerary builder", "Email support"], cta: "Start Free Trial" },
  { name: "Package Two", price: "$29.95", period: "/mo", popular: true, features: ["Up to 25 active events", "500 contacts", "Client portal", "Payment tracking", "Priority support"], cta: "Start Free Trial" },
  { name: "Package Three", price: "$49.95", period: "/mo", features: ["Unlimited events & contacts", "Advanced analytics", "White-label options", "Dedicated support", "API access"], cta: "Start Free Trial" },
];

const Index = () => {
  return (
    <>
      <Helmet>
        <title>Itinerary Assistant | The CRM Built for Event Planners</title>
        <meta
          name="description"
          content="Itinerary Assistant is the all-in-one CRM for event planners. Manage clients, events, vendors, invoicing, and more. Start your 14-day free trial today."
        />
        <link rel="canonical" href="https://theitineraryassistant.com" />
      </Helmet>

      <Navbar />
      <main>
        <HeroSection />

        {/* Features */}
        <section className="py-24 bg-background">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-16"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h2 className="text-3xl md:text-4xl font-serif font-medium text-foreground mb-4">
                Everything You Need to Run Your Planning Business
              </h2>
              <p className="text-muted-foreground font-sans max-w-2xl mx-auto">
                Stop juggling spreadsheets, emails, and sticky notes. Itinerary Assistant brings it all together.
              </p>
            </motion.div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
              {features.map((f, i) => (
                <motion.div
                  key={f.title}
                  className="bg-card border border-border rounded-sm p-8 hover:shadow-lg hover:border-accent/50 transition-all"
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                >
                  <div className="w-12 h-12 rounded-sm bg-accent/10 flex items-center justify-center mb-4">
                    <f.icon className="w-6 h-6 text-accent" />
                  </div>
                  <h3 className="text-lg font-serif font-medium text-foreground mb-2">{f.title}</h3>
                  <p className="text-muted-foreground font-sans text-sm">{f.desc}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Social proof */}
        <section className="py-16 bg-muted">
          <div className="container mx-auto px-6 text-center">
            <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-6">
              Trusted by Event Planners Everywhere
            </p>
            <div className="flex flex-wrap justify-center gap-12 items-center opacity-60">
              <span className="text-2xl font-serif text-foreground">Weddings & Co</span>
              <span className="text-2xl font-serif text-foreground">Summit Events</span>
              <span className="text-2xl font-serif text-foreground">Bloom Studio</span>
              <span className="text-2xl font-serif text-foreground">Elevate Planning</span>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="py-24 bg-background">
          <div className="container mx-auto px-6">
            <motion.div
              className="text-center mb-16"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <h2 className="text-3xl md:text-4xl font-serif font-medium text-foreground mb-4">
                Simple, Transparent Pricing
              </h2>
              <p className="text-muted-foreground font-sans">
                Start free for 14 days. No credit card required.
              </p>
            </motion.div>
            <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
              {tiers.map((tier, i) => (
                <motion.div
                  key={tier.name}
                  className={`relative bg-card border rounded-sm p-8 flex flex-col ${
                    tier.popular ? "border-accent shadow-lg scale-105" : "border-border"
                  }`}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                >
                  {tier.popular && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-accent text-accent-foreground text-xs font-sans font-bold tracking-widest uppercase rounded-full">
                      Most Popular
                    </span>
                  )}
                  <h3 className="text-xl font-serif font-medium text-foreground">{tier.name}</h3>
                  <div className="mt-4 mb-6">
                    <span className="text-4xl font-serif font-semibold text-foreground">{tier.price}</span>
                    <span className="text-muted-foreground font-sans text-sm">{tier.period}</span>
                  </div>
                  <ul className="space-y-3 mb-8 flex-1">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-sm font-sans text-foreground">
                        <CheckCircle2 className="w-4 h-4 text-accent shrink-0" /> {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to="/auth"
                    className={`block text-center py-3 font-sans font-semibold text-xs tracking-widest uppercase rounded-sm transition-colors ${
                      tier.popular
                        ? "bg-accent text-accent-foreground hover:bg-gold-dark"
                        : "bg-primary text-primary-foreground hover:bg-navy-light"
                    }`}
                  >
                    {tier.cta}
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-24 bg-primary">
          <div className="container mx-auto px-6 text-center">
            <h2 className="text-3xl md:text-4xl font-serif font-medium text-primary-foreground mb-4">
              Ready to Streamline Your Planning Business?
            </h2>
            <p className="text-gold-light/80 font-sans mb-8 max-w-xl mx-auto">
              Join hundreds of event planners who save hours every week with Itinerary Assistant.
            </p>
            <Link
              to="/auth"
              className="inline-block px-10 py-4 bg-accent text-accent-foreground font-sans font-semibold text-sm tracking-widest uppercase rounded-sm hover:bg-gold-dark transition-colors"
            >
              Start Your Free Trial
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default Index;
