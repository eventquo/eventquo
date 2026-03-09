import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { Check, X, Loader2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";

const packages = [
  {
    id: "package-1",
    name: "Starter",
    price: "$15.95",
    priceNote: "/mo",
  },
  {
    id: "package-2",
    name: "Professional",
    price: "$34.95",
    priceNote: "/mo",
    featured: true,
  },
  {
    id: "package-3",
    name: "Business",
    price: "$49.95",
    priceNote: "/mo",
  },
];

interface FeatureRow {
  label: string;
  values: (boolean | string)[];
  addon?: string;
}

const featureRows: FeatureRow[] = [
  { label: "To Do", values: [true, true, true] },
  { label: "Task Flows", values: [false, true, true] },
  { label: "Contacts/Vendors", values: ["50", "500", "5,000"], addon: "$0.10/Contact" },
  { label: "Events", values: ["5", "25", "100"], addon: "$0.10/Event" },
  { label: "Staff", values: [false, false, true] },
  { label: "Forms", values: [false, true, true] },
  { label: "Payments", values: [false, true, true] },
  { label: "Messages", values: [false, true, true] },
  { label: "Custom Branding", values: [false, false, true] },
  { label: "Users", values: ["1", "2", "5"], addon: "$10/User" },
];

const Services = () => {
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleBook = async (packageId: string) => {
    setLoadingId(packageId);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { packageId },
      });
      if (error) throw error;
      if (data?.url) {
        window.open(data.url, "_blank");
      }
    } catch (e) {
      console.error("Checkout error:", e);
    }
    setLoadingId(null);
  };

  return (
    <>
      <Helmet>
        <title>Pricing & Plans | EventQuo</title>
        <meta name="description" content="Choose the right EventQuo plan for your business. Starter, Professional, or Business — all with flexible overage billing." />
      </Helmet>

      <Navbar />

      <main className="pt-28 pb-24">
        {/* Header */}
        <section className="container mx-auto px-6 text-center mb-16">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4">Simple, Transparent Pricing</p>
            <h1 className="text-4xl md:text-5xl font-serif font-light text-foreground leading-tight">Choose Your Plan</h1>
            <p className="mt-4 text-muted-foreground font-sans max-w-xl mx-auto">All plans include a free trial. Overages are billed automatically — no surprises.</p>
          </motion.div>
        </section>

        {/* Comparison Table */}
        <section className="container mx-auto px-6 mb-24">
          <motion.div
            className="max-w-4xl mx-auto"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
          >
            <div className="overflow-x-auto rounded-sm border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left px-5 py-4 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground w-[200px]">
                      Feature
                    </th>
                    {packages.map((pkg) => (
                      <th
                        key={pkg.id}
                        className={`text-center px-5 py-4 font-sans font-semibold text-xs tracking-widest uppercase ${
                          pkg.featured ? "text-accent" : "text-muted-foreground"
                        }`}
                      >
                        {pkg.name}
                      </th>
                    ))}
                    <th className="text-center px-5 py-4 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">
                      Add-Ons
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {featureRows.map((row, i) => (
                    <tr
                      key={row.label}
                      className={`border-b border-border last:border-0 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}
                    >
                      <td className="px-5 py-3.5 font-sans font-medium text-foreground">{row.label}</td>
                      {row.values.map((val, j) => (
                        <td key={j} className="text-center px-5 py-3.5">
                          {val === true ? (
                            <Check className="w-4.5 h-4.5 text-emerald-500 mx-auto" />
                          ) : val === false ? (
                            <X className="w-4.5 h-4.5 text-destructive/60 mx-auto" />
                          ) : (
                            <span className="text-sm font-sans font-semibold text-foreground">{val}</span>
                          )}
                        </td>
                      ))}
                      <td className="text-center px-5 py-3.5 text-xs font-sans text-muted-foreground">
                        {row.addon || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {/* Price row */}
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/20">
                    <td className="px-5 py-5 font-sans font-bold text-foreground text-sm">Price</td>
                    {packages.map((pkg) => (
                      <td key={pkg.id} className="text-center px-5 py-5">
                        <span className={`text-2xl font-serif font-semibold ${pkg.featured ? "text-accent" : "text-foreground"}`}>
                          {pkg.price}
                        </span>
                        <span className="text-muted-foreground font-sans text-xs">{pkg.priceNote}</span>
                      </td>
                    ))}
                    <td />
                  </tr>
                  <tr>
                    <td />
                    {packages.map((pkg) => (
                      <td key={pkg.id} className="text-center px-5 pb-5 pt-2">
                        <button
                          onClick={() => handleBook(pkg.id)}
                          disabled={loadingId === pkg.id}
                          className={`w-full max-w-[160px] py-2.5 font-sans font-semibold text-xs tracking-widest uppercase rounded-sm transition-colors flex items-center justify-center gap-2 mx-auto disabled:opacity-50 ${
                            pkg.featured
                              ? "bg-accent text-accent-foreground hover:bg-accent/90"
                              : "bg-primary text-primary-foreground hover:bg-primary/90"
                          }`}
                        >
                          {loadingId === pkg.id && <Loader2 className="w-4 h-4 animate-spin" />}
                          Get Started
                        </button>
                      </td>
                    ))}
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-center text-xs text-muted-foreground mt-6">
              All plans include a free trial. Overages are billed at the end of each billing cycle based on peak usage.
            </p>
          </motion.div>
        </section>
      </main>

      <ContactForm />
      <Footer />
    </>
  );
};

export default Services;
