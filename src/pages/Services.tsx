import SEO from "@/components/SEO";
import { motion } from "framer-motion";
import { Check, X, Loader2 } from "lucide-react";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PLAN_TIERS, detectUserCountry, getUserCurrencySymbol } from "@/hooks/useAuth";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";

const Services = () => {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const country = useMemo(() => detectUserCountry(), []);
  const currencySymbol = useMemo(() => getUserCurrencySymbol(), []);

  const packages = [
    {
      id: "package_one",
      name: "Starter",
      price: `${currencySymbol}${PLAN_TIERS.package_one.price}`,
      priceNote: "/mo",
    },
    {
      id: "package_two",
      name: "Professional",
      price: `${currencySymbol}${PLAN_TIERS.package_two.price}`,
      priceNote: "/mo",
      featured: true,
    },
    {
      id: "package_three",
      name: "Business",
      price: `${currencySymbol}${PLAN_TIERS.package_three.price}`,
      priceNote: "/mo",
    },
  ];

interface FeatureRow {
  label: string;
  values: (boolean | string)[];
}

const featureRows: FeatureRow[] = [
  { label: "Active Projects", values: ["3", "Unlimited", "Unlimited"] },
  { label: "Team Seats", values: ["1", "3", "10"] },
  { label: "Contacts & Leads", values: ["Unlimited", "Unlimited", "Unlimited"] },
  { label: "Client Portal & To-Do Lists", values: [true, true, true] },
  { label: "Booking Links", values: [true, true, true] },
  { label: "Stripe Payment Processing", values: [true, true, true] },
  { label: "Email Sync (Gmail/IMAP)", values: [true, true, true] },
  { label: "CAD Seating Planner & Floorplans", values: [false, true, true] },
  { label: "Omnichannel Inbox (SMS & Dialer)", values: [false, true, true] },
  { label: "Vendor Portals & Ratings", values: [false, true, true] },
  { label: "Design Approvals", values: [false, true, true] },
  { label: "Task Flow Automations", values: [false, false, true] },
  { label: "Advanced Analytics in Every Module", values: [false, false, true] },
  { label: "Staff Portals & Scheduling", values: [false, false, true] },
  { label: "Custom Branding & White-Labeling", values: [false, false, true] },
  { label: "Custom Domain Mapping", values: [false, false, true] },
  { label: "Mass Email Outreach", values: [false, false, true] },
  { label: "Remove “Powered by EventQuo” Branding", values: [false, false, true] },
];

  const handleBook = async (packageId: string) => {
    setLoadingId(packageId);
    try {
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { packageId, country },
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
      <SEO
        title="Plans & Features | EventQuo"
        description="Choose the right EventQuo plan for your business. Starter, Professional, or Business — unlimited events and contacts on every plan."
        path="/services"
      />

      <Navbar />

      <main className="pt-28 pb-24">
        {/* Header */}
        <section className="container mx-auto px-6 text-center mb-16">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4 text-gray-500">Simple, Transparent Pricing</p>
            <h1 className="text-4xl md:text-5xl font-serif font-light text-foreground leading-tight">Choose Your Plan</h1>
            <p className="mt-4 text-muted-foreground font-sans max-w-xl mx-auto">All plans include a 14-day free trial. Unlimited events and contacts on every tier.</p>
          </motion.div>
        </section>

        {/* Comparison Table */}
        <section className="container mx-auto px-6 mb-24">
          <motion.div
            className="max-w-5xl mx-auto"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className="text-left px-6 py-5 font-sans font-semibold text-[10px] tracking-[0.2em] uppercase text-primary-foreground/60 bg-muted/40 rounded-tl-xl border-b border-border">
                      Feature
                    </th>
                    {packages.map((pkg, idx) => (
                      <th
                        key={pkg.id}
                        className={`text-center px-6 py-5 font-sans font-semibold text-[10px] tracking-[0.2em] uppercase border-b border-border bg-muted/40 ${
                          idx === packages.length - 1 ? "rounded-tr-xl" : ""
                        } ${pkg.featured ? "text-accent" : "text-primary-foreground/60"}`}
                      >
                        {pkg.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {featureRows.map((row, i) => (
                    <tr key={row.label} className="group transition-colors hover:bg-accent/[0.03]">
                      <td className={`px-6 py-4 font-sans text-[13px] font-normal text-muted-foreground border-b border-border/50 ${
                        i === featureRows.length - 1 ? "rounded-bl-xl" : ""
                      }`}>
                        {row.label}
                      </td>
                      {row.values.map((val, j) => (
                        <td
                          key={j}
                          className={`text-center px-6 py-4 border-b border-border/50 ${
                            i === featureRows.length - 1 && j === row.values.length - 1 ? "rounded-br-xl" : ""
                          }`}
                        >
                          {val === true ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-accent/10">
                              <Check className="w-3.5 h-3.5 text-accent" />
                            </span>
                          ) : val === false ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted/60">
                              <X className="w-3.5 h-3.5 text-muted-foreground/40" />
                            </span>
                          ) : (
                            <span className="text-[13px] font-sans font-medium text-muted-foreground">{val}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {/* Price row */}
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/20">
                    <td className="px-6 py-5 font-sans font-bold text-foreground text-sm rounded-bl-xl">Price</td>
                    {packages.map((pkg, idx) => (
                      <td key={pkg.id} className={`text-center px-6 py-5 ${idx === packages.length - 1 ? "rounded-br-xl" : ""}`}>
                        <span className={`text-2xl font-serif font-semibold ${pkg.featured ? "text-accent" : "text-foreground"}`}>
                          {pkg.price}
                        </span>
                        <span className="text-muted-foreground font-sans text-xs">{pkg.priceNote}</span>
                      </td>
                    ))}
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
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-center text-xs text-muted-foreground mt-6">
              All plans include a 14-day free trial. No credit card required. Your founder rate is honored for as long as you remain a member.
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
