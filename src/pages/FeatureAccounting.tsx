import SEO from "@/components/SEO";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Receipt, PieChart, FileSpreadsheet, TrendingUp,
  Calculator, CreditCard, Tags, Upload,
  BarChart3, DollarSign, FileText, Search,
} from "lucide-react";
import invoicesImg from "@/assets/feature-accounting-invoices.png";
import expensesImg from "@/assets/feature-accounting-expenses.png";
import reportsImg from "@/assets/feature-accounting-reports.png";
import { ROUTES } from "@/lib/routes";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1, y: 0,
    transition: { duration: 0.7, delay: i * 0.12 },
  }),
};

const invoiceFeatures = [
  { icon: Receipt, title: "Invoice Generation", desc: "Create professional invoices with custom line items, tax rates, and payment terms — all tied to your client records." },
  { icon: CreditCard, title: "Payment Tracking", desc: "Monitor pending, paid, and refunded invoices at a glance with real-time status cards and quick-action buttons." },
  { icon: DollarSign, title: "Multiple Payment Methods", desc: "Accept payments via Stripe, e-Transfer, cheque, or cash — all tracked within a single unified ledger." },
  { icon: FileText, title: "Booking Link Invoices", desc: "Attach invoices to booking links so clients can review, sign agreements, and pay in one seamless flow." },
];

const expenseFeatures = [
  { icon: Tags, title: "Custom Categories", desc: "Organize expenses by category — office supplies, travel, marketing, and more — with color-coded labels for instant recognition." },
  { icon: Upload, title: "CSV Bank Import", desc: "Bulk-import bank statements with intelligent header mapping to categorize transactions in seconds." },
  { icon: Calculator, title: "Tax Deduction Tracking", desc: "Flag deductible expenses and track HST/GST paid automatically for stress-free tax season preparation." },
  { icon: Search, title: "Search & Filter", desc: "Find any expense instantly with full-text search and category filtering across your entire financial history." },
];

const reportFeatures = [
  { icon: PieChart, title: "Profit & Loss Statements", desc: "Generate detailed P&L reports with revenue breakdowns by category, giving you a clear picture of your business health." },
  { icon: BarChart3, title: "Monthly Breakdown Charts", desc: "Visualize revenue vs. expenses month-over-month with stacked bar charts and net profit indicators." },
  { icon: TrendingUp, title: "Revenue & Expense Reports", desc: "Drill into dedicated revenue and expense views with date-range filtering to analyze any period you choose." },
  { icon: FileSpreadsheet, title: "Tax Summary Reports", desc: "Pull GST/HST summaries instantly to simplify your quarterly or annual tax filings." },
];

const screenshots = [
  { img: invoicesImg, alt: "EventQuo Invoice Management Dashboard", caption: "Track all invoices with status cards, payment methods, and quick actions." },
  { img: expensesImg, alt: "EventQuo Expense Tracking", caption: "Categorize expenses, flag deductions, and import bank statements in bulk." },
  { img: reportsImg, alt: "EventQuo Profit & Loss Reports", caption: "Generate P&L statements with monthly breakdowns and category analysis." },
];

const FeatureAccounting = () => (
  <>
    <SEO
      title="Accounting & Reports | EventQuo — Financial Tools for Event Planners"
      description="Track invoices, manage expenses, and generate P&L reports — all within EventQuo. Built-in accounting tools designed for event planning businesses."
      path="/features/accounting-and-reports-for-event-planners"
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
            Your Finances,{" "}
            <span className="text-accent italic text-gray-500">Simplified</span>
          </motion.h1>
          <motion.p
            className="mt-6 text-primary-foreground/70 font-sans text-lg tracking-wide max-w-2xl mx-auto"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.5 }}
          >
            Invoicing, expense tracking, and financial reporting — purpose-built for event planners who want clarity without complexity.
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

      {/* Screenshots */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl space-y-20">
          {screenshots.map((s, idx) => (
            <motion.div
              key={s.alt}
              className="space-y-4"
              initial="hidden" whileInView="visible" viewport={{ once: true }} custom={idx} variants={fadeUp}
            >
              <div className="rounded-lg overflow-hidden shadow-xl border border-border">
                <img src={s.img} alt={s.alt} className="w-full" loading="lazy" />
              </div>
              <p className="text-center text-sm text-muted-foreground font-sans">{s.caption}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Invoicing Section */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Invoicing</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Create, Send & Track Invoices
            </h2>
            <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
              Professional invoicing that connects directly to your client records, events, and booking workflows.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {invoiceFeatures.map((f, i) => (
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

      {/* Expense Tracking Section */}
      <section className="py-20 md:py-28 bg-background">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Expenses</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Every Dollar, Accounted For
            </h2>
            <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
              From daily coffee receipts to major vendor deposits — track, categorize, and report on every business expense.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {expenseFeatures.map((f, i) => (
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

      {/* Reports Section */}
      <section className="py-20 md:py-28 bg-muted">
        <div className="container mx-auto px-6 max-w-6xl">
          <motion.div
            className="text-center mb-16"
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-3 text-gray-500">Reports</p>
            <h2 className="text-3xl md:text-4xl font-serif font-light text-foreground">
              Insights That Drive Decisions
            </h2>
            <p className="mt-4 text-muted-foreground font-sans max-w-2xl mx-auto">
              Real-time financial reports so you always know where your business stands — no spreadsheets required.
            </p>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {reportFeatures.map((f, i) => (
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

      {/* CTA */}
      <section className="py-20 bg-primary">
        <div className="container mx-auto px-6 text-center">
          <motion.div
            initial="hidden" whileInView="visible" viewport={{ once: true }} custom={0} variants={fadeUp}
          >
            <h2 className="text-3xl md:text-4xl font-serif font-light text-primary-foreground mb-4">
              Ready to Take Control of Your Finances?
            </h2>
            <p className="text-primary-foreground/70 font-sans max-w-xl mx-auto mb-8">
              Join event planners who've replaced spreadsheets with EventQuo's built-in accounting tools.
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

export default FeatureAccounting;
