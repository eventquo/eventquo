import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import { Check, Star } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const packages = [
  {
    name: "Custom Itinerary",
    price: "$149",
    badge: "Most Popular",
    featured: true,
    description:
      "A fully personalized, day-by-day Okanagan itinerary tailored to your travel dates, preferences, and budget.",
    features: [
      "Deep-dive travel preferences questionnaire",
      "Day-by-day itinerary with times & directions",
      "Restaurant & winery reservations list",
      "Hidden gems & local insider tips",
      "Accommodation recommendations",
      "One round of revisions included",
      "Delivered within 5 business days",
    ],
  },
  {
    name: "Concierge Experience",
    price: "$349",
    badge: null,
    featured: false,
    description:
      "Everything in the Custom Itinerary, plus hands-on concierge support throughout your entire trip.",
    features: [
      "Everything in Custom Itinerary",
      "We book all reservations for you",
      "Real-time trip support via text",
      "On-the-fly itinerary adjustments",
      "Priority response times",
      "Two rounds of revisions",
      "VIP access requests at select venues",
    ],
  },
  {
    name: "Group & Event Planning",
    price: "$499",
    badge: null,
    featured: false,
    description:
      "Perfect for bachelorettes, corporate retreats, family reunions, and special celebrations in the Okanagan.",
    features: [
      "Everything in Concierge Experience",
      "Group logistics coordination",
      "Custom activity & event planning",
      "Group dining reservations",
      "Transportation coordination",
      "Dedicated event liaison",
      "Unlimited revisions",
    ],
  },
];

const addons = [
  { name: "Extra Revision Round", price: "$35" },
  { name: "Rush Delivery (48 hrs)", price: "$50" },
  { name: "Airport Transfer Booking", price: "$25" },
  { name: "Surprise Experience Add-on", price: "$75" },
];

const Services = () => {
  return (
    <>
      <Helmet>
        <title>Services & Packages | The Itinerary Assistant</title>
        <meta
          name="description"
          content="Choose from our Okanagan travel concierge packages. Custom itineraries, full concierge experiences, and group event planning — all stress-free."
        />
      </Helmet>

      <Navbar />

      <main className="pt-28 pb-24">
        {/* Header */}
        <section className="container mx-auto px-6 text-center mb-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4">
              Our Packages
            </p>
            <h1 className="text-4xl md:text-5xl font-serif font-light text-foreground leading-tight">
              Find Your Perfect Okanagan Escape
            </h1>
            <p className="mt-4 text-muted-foreground font-sans max-w-xl mx-auto">
              Whether you need a curated plan or a full concierge experience, we
              have the perfect package for your stress-free Okanagan vacation.
            </p>
          </motion.div>
        </section>

        {/* Pricing Cards */}
        <section className="container mx-auto px-6 mb-24">
          <div className="grid lg:grid-cols-3 gap-8 max-w-6xl mx-auto items-start">
            {packages.map((pkg, i) => (
              <motion.div
                key={pkg.name}
                className={`relative rounded-sm border p-8 md:p-10 ${
                  pkg.featured
                    ? "border-accent shadow-xl bg-background lg:scale-105 lg:-my-4 z-10"
                    : "border-border bg-background shadow-sm"
                }`}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: i * 0.15 }}
              >
                {pkg.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-1 bg-accent text-accent-foreground font-sans text-[10px] font-bold tracking-widest uppercase rounded-full">
                      <Star className="w-3 h-3" />
                      {pkg.badge}
                    </span>
                  </div>
                )}

                <h3 className="text-2xl font-serif font-medium text-foreground mb-2">
                  {pkg.name}
                </h3>
                <p className="text-muted-foreground font-sans text-sm mb-6">
                  {pkg.description}
                </p>
                <div className="mb-8">
                  <span className="text-4xl font-serif font-semibold text-foreground">
                    {pkg.price}
                  </span>
                  <span className="text-muted-foreground font-sans text-sm ml-1">
                    CAD
                  </span>
                </div>

                <ul className="space-y-3 mb-8">
                  {pkg.features.map((f) => (
                    <li key={f} className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                      <span className="text-sm font-sans text-muted-foreground">
                        {f}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  className={`w-full py-3.5 font-sans font-semibold text-xs tracking-widest uppercase rounded-sm transition-colors ${
                    pkg.featured
                      ? "bg-accent text-accent-foreground hover:bg-gold-dark"
                      : "bg-primary text-primary-foreground hover:bg-navy-light"
                  }`}
                >
                  Book Now & Secure Draft
                </button>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Add-ons */}
        <section className="container mx-auto px-6">
          <div className="max-w-2xl mx-auto">
            <motion.div
              className="text-center mb-10"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <p className="text-accent font-sans text-xs tracking-[0.3em] uppercase mb-4">
                Enhance Your Experience
              </p>
              <h2 className="text-3xl font-serif font-light text-foreground">
                Add-Ons
              </h2>
            </motion.div>

            <div className="space-y-4">
              {addons.map((addon, i) => (
                <motion.div
                  key={addon.name}
                  className="flex items-center justify-between p-5 bg-muted rounded-sm border border-border"
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: i * 0.1 }}
                >
                  <span className="font-sans text-sm text-foreground font-medium">
                    {addon.name}
                  </span>
                  <span className="font-serif text-lg text-foreground font-semibold">
                    {addon.price}
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default Services;
