import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { Check, Star, Loader2 } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ContactForm from "@/components/ContactForm";

const packages = [
  {
    id: "package-1",
    name: "Custom Itinerary",
    subtitle: "Planning Only",
    price: "$350",
    priceNote: "up to 2 days",
    badge: "Most Popular",
    featured: true,
    description: "Ideal for travellers who want expert guidance and local insight, with the freedom to book on their own.",
    features: [
      "Fully customized itinerary for up to 2 days",
      "Designed for a party of up to 4",
      "Detailed activity and dining recommendations",
      "Direct booking links, pricing, and contact info for each suggestion",
      "Timing guidance, travel flow, and local tips",
      "Backup ideas and weather-friendly alternatives",
    ],
    extras: ["Additional days: $95 per day", "Additional guests: $15 per person"],
    note: "No bookings or reservations are made on your behalf.",
  },
  {
    id: "package-2",
    name: "Done-For-You Itinerary + Bookings",
    subtitle: null,
    price: "$500",
    priceNote: "up to 2 days",
    badge: null,
    featured: false,
    description: "For travellers who want everything organized, confirmed, and easy to manage.",
    features: [
      "Fully customized itinerary for up to 2 days",
      "Booking and reservation management for all selected activities",
      "Designed for a party of up to 4",
      "Clean, organized booking confirmation package",
      "Dates, times, locations, and contact details",
      "Confirmation numbers and policies",
      "Backup options and alternate recommendations",
      "Freedom to make changes if plans shift",
    ],
    extras: ["Additional days: $145 per day", "Additional guests: $15 per person", "15% booking management fee on all secured bookings"],
    note: null,
  },
  {
    id: "package-3",
    name: "The Big Bang Concierge",
    subtitle: "White-glove, on-call support",
    price: "$750",
    priceNote: "per day",
    badge: null,
    featured: false,
    description: "Designed for guests who want complete support and flexibility during their trip.",
    features: [
      "Personalized daily itinerary planning & real-time adjustments",
      "Booking and reservation management",
      "On-call concierge support throughout your event",
      "Priority assistance for changes, weather pivots, or last-minute requests",
      "One dedicated point of contact",
    ],
    postTrip: [
      "All booking confirmations",
      "Full cost breakdown",
      "Vendor contact details",
      "Reference documentation for future visits",
    ],
    extras: ["No minimum or maximum number of days", "15% booking management fee on all secured bookings"],
    note: null,
  },
];

const addons = [
  { id: "addon-accommodation", emoji: "🏡", name: "Accommodation Sourcing & Booking", price: "$300 + 15% booking fee", description: "Research, vetting, and booking of accommodations matched to group size, preferences, and budget." },
  { id: "addon-transport", emoji: "🚗", name: "Vehicle & Transportation Coordination", price: "$300 + 15% booking fee", description: "Full transportation logistics handled for your Okanagan stay." },
  { id: "addon-extra-days", emoji: "📅", name: "Extra Days", price: "$95/day", description: "Extend your itinerary planning with additional days of curated activities." },
  { id: "addon-extra-people", emoji: "👥", name: "Extra People", price: "$15/guest", description: "Add more guests to your itinerary planning experience." },
];

const Services = () => {
const [loadingId, setLoadingId] = useState<string | null>(null);
  const [selectedAddons, setSelectedAddons] = useState<Record<string, string[]>>({});
  const [addonQuantities, setAddonQuantities] = useState<Record<string, Record<string, number>>>({});

  const toggleAddon = (packageId: string, addonId: string) => {
    setSelectedAddons((prev) => {
      const current = prev[packageId] || [];
      return {
        ...prev,
        [packageId]: current.includes(addonId)
          ? current.filter((id) => id !== addonId)
          : [...current, addonId],
      };
    });
  };

  const getAddonQty = (packageId: string, addonId: string) => {
    return addonQuantities[packageId]?.[addonId] || 1;
  };

  const setAddonQty = (packageId: string, addonId: string, qty: number) => {
    setAddonQuantities((prev) => ({
      ...prev,
      [packageId]: { ...prev[packageId], [addonId]: Math.max(1, qty) },
    }));
  };

  const handleBook = async (packageId: string) => {
    setLoadingId(packageId);
    try {
      const addonIds = selectedAddons[packageId] || [];
      const quantities: Record<string, number> = {};
      for (const id of addonIds) {
        quantities[id] = getAddonQty(packageId, id);
      }
      const { data, error } = await supabase.functions.invoke("create-payment", {
        body: { packageId, addonIds, quantities },
      });
      if (error) throw error;
      if (data?.url) {
        window.open(data.url, "_blank");
      }
    } catch (e) {
      console.error("Payment error:", e);
    }
    setLoadingId(null);
  };

  return (
    <>
      <Helmet>
        <title>Services & Packages | The Itinerary Assistant</title>
        <meta name="description" content="Choose from our Okanagan travel concierge packages. Custom itineraries, full concierge experiences, and group event planning — all stress-free." />
      </Helmet>

      <Navbar />

      <main className="pt-28 pb-24">
        {/* Header */}
        <section className="container mx-auto px-6 text-center mb-16">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4">Okanagan Concierge Services</p>
            <h1 className="text-4xl md:text-5xl font-serif font-light text-foreground leading-tight">Find Your Perfect Okanagan Escape</h1>
            <p className="mt-4 text-muted-foreground font-sans max-w-xl mx-auto">Thoughtfully planned. Locally curated. Stress-free.</p>
          </motion.div>
        </section>

        {/* Pricing Cards */}
        <section className="container mx-auto px-6 mb-24">
          <div className="grid lg:grid-cols-3 gap-8 max-w-6xl mx-auto items-start">
            {packages.map((pkg, i) => {
              const pkgAddons = selectedAddons[pkg.id] || [];
              return (
                <motion.div
                  key={pkg.id}
                  className={`relative rounded-sm border flex flex-col p-8 md:p-10 ${
                    pkg.featured ? "border-accent shadow-xl bg-background lg:scale-105 lg:-my-4 z-10" : "border-border bg-background shadow-sm"
                  }`}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: i * 0.15 }}
                >
                  {pkg.badge && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1.5 px-4 py-1 bg-accent text-accent-foreground font-sans text-[10px] font-bold tracking-widest uppercase rounded-full whitespace-nowrap">
                        <Star className="w-3 h-3" /> {pkg.badge}
                      </span>
                    </div>
                  )}
                  <div>
                    <p className="text-accent font-sans text-[10px] tracking-[0.3em] uppercase mb-1">✨ Package {i + 1}</p>
                    <h3 className="text-2xl font-serif font-medium text-foreground mb-1">{pkg.name}</h3>
                    {pkg.subtitle && <p className="text-muted-foreground font-sans text-xs italic mb-3">{pkg.subtitle}</p>}
                    <p className="text-muted-foreground font-sans text-sm mb-6">{pkg.description}</p>
                  </div>
                  <div className="mb-6">
                    <span className="text-4xl font-serif font-semibold text-foreground">{pkg.price}</span>
                    <span className="text-muted-foreground font-sans text-sm ml-2">— {pkg.priceNote}</span>
                  </div>
                  <p className="text-xs font-sans font-semibold tracking-widest uppercase text-foreground mb-3">Includes</p>
                  <ul className="space-y-2.5 mb-6">
                    {pkg.features.map((f) => (
                      <li key={f} className="flex items-start gap-3">
                        <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                        <span className="text-sm font-sans text-muted-foreground">{f}</span>
                      </li>
                    ))}
                  </ul>
                  {"postTrip" in pkg && pkg.postTrip && (
                    <>
                      <p className="text-xs font-sans font-semibold tracking-widest uppercase text-foreground mb-3">Post-Trip Documentation</p>
                      <ul className="space-y-2.5 mb-6">
                        {pkg.postTrip.map((f) => (
                          <li key={f} className="flex items-start gap-3">
                            <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                            <span className="text-sm font-sans text-muted-foreground">{f}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <p className="text-xs font-sans font-semibold tracking-widest uppercase text-foreground mb-3">Additional Pricing</p>
                  <ul className="space-y-1.5 mb-6">
                    {pkg.extras.map((e) => (
                      <li key={e} className="text-sm font-sans text-muted-foreground">• {e}</li>
                    ))}
                  </ul>
                  {pkg.note && <p className="text-xs font-sans italic text-muted-foreground mb-6 border-l-2 border-accent/30 pl-3">{pkg.note}</p>}

                  {/* Optional Add-ons */}
                  <div className="mb-6 border-t border-border pt-4">
                    <p className="text-xs font-sans font-semibold tracking-widest uppercase text-foreground mb-3">Optional Add-Ons</p>
                    <div className="space-y-2.5">
                      {addons.map((addon) => {
                        const hasQty = addon.id === "addon-extra-days" || addon.id === "addon-extra-people";
                        const isChecked = pkgAddons.includes(addon.id);
                        return (
                          <div key={addon.id} className="space-y-1.5">
                            <label className="flex items-start gap-3 cursor-pointer group">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleAddon(pkg.id, addon.id)}
                                className="mt-1 h-4 w-4 rounded border-border text-accent focus:ring-accent"
                              />
                              <div>
                                <span className="text-sm font-sans font-medium text-foreground group-hover:text-accent transition-colors">
                                  {addon.emoji} {addon.name}
                                </span>
                                <span className="text-xs text-muted-foreground block">{addon.price}</span>
                              </div>
                            </label>
                            {hasQty && isChecked && (
                              <div className="ml-7 flex items-center gap-2">
                                <button type="button" onClick={() => setAddonQty(pkg.id, addon.id, getAddonQty(pkg.id, addon.id) - 1)} className="w-7 h-7 rounded border border-border text-foreground flex items-center justify-center text-sm hover:bg-muted">−</button>
                                <span className="text-sm font-sans font-medium w-6 text-center">{getAddonQty(pkg.id, addon.id)}</span>
                                <button type="button" onClick={() => setAddonQty(pkg.id, addon.id, getAddonQty(pkg.id, addon.id) + 1)} className="w-7 h-7 rounded border border-border text-foreground flex items-center justify-center text-sm hover:bg-muted">+</button>
                                <span className="text-xs text-muted-foreground">
                                  {addon.id === "addon-extra-days" ? "day(s)" : "guest(s)"}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-auto">
                    <button
                      onClick={() => handleBook(pkg.id)}
                      disabled={loadingId === pkg.id}
                      className={`w-full py-3.5 font-sans font-semibold text-xs tracking-widest uppercase rounded-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 ${
                        pkg.featured ? "bg-accent text-accent-foreground hover:bg-gold-dark" : "bg-primary text-primary-foreground hover:bg-navy-light"
                      }`}
                    >
                      {loadingId === pkg.id && <Loader2 className="w-4 h-4 animate-spin" />}
                      Book Now & Secure Draft
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      </main>

      <ContactForm />
      <Footer />
    </>
  );
};

export default Services;
