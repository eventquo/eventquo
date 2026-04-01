import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Helmet } from "react-helmet-async";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MapPin, Calendar, Heart, Lock, Camera, ChevronDown, Gift, HelpCircle, ExternalLink, Utensils, Hotel, Compass } from "lucide-react";
import WeddingRsvpSection from "@/components/wedding/WeddingRsvpSection";
import { motion } from "framer-motion";

interface RegistryItem { name: string; url: string; }
interface FaqItem { question: string; answer: string; }
interface TravelSuggestion { category: string; name: string; description: string; url: string; }

interface WeddingSite {
  id: string;
  couple_names: string;
  about_text: string;
  wedding_date: string | null;
  venue_name: string | null;
  venue_address: string | null;
  hero_image_url: string | null;
  gallery_images: string[];
  sections: string[];
  color_accent: string;
  font_pair: string;
  template: string;
  password: string | null;
  is_published: boolean;
  trip_id: string | null;
  registry_items: RegistryItem[];
  faq_items: FaqItem[];
  travel_suggestions: TravelSuggestion[];
}

// ─── Template Styles ─────────────────────────────
const templateStyles: Record<string, { bg: string; text: string; heroOverlay: string; sectionBg: string; fontClass: string }> = {
  classic: { bg: "bg-[#faf8f5]", text: "text-[#2c2420]", heroOverlay: "from-black/60 to-black/20", sectionBg: "bg-white", fontClass: "font-serif" },
  modern: { bg: "bg-white", text: "text-[#1a1a1a]", heroOverlay: "from-black/50 to-transparent", sectionBg: "bg-[#f5f5f5]", fontClass: "font-sans" },
  garden: { bg: "bg-[#f4f7f4]", text: "text-[#2d3b2d]", heroOverlay: "from-[#2d3b2d]/60 to-transparent", sectionBg: "bg-white", fontClass: "font-serif" },
  boho: { bg: "bg-[#faf5ef]", text: "text-[#5c4a37]", heroOverlay: "from-[#5c4a37]/50 to-transparent", sectionBg: "bg-[#f5efe7]", fontClass: "font-sans" },
  coastal: { bg: "bg-[#f0f7fa]", text: "text-[#1a3a4a]", heroOverlay: "from-[#1a3a4a]/50 to-transparent", sectionBg: "bg-white", fontClass: "font-sans" },
  glamour: { bg: "bg-[#0d0d0d]", text: "text-[#f0e6d3]", heroOverlay: "from-black/70 to-black/30", sectionBg: "bg-[#1a1a1a]", fontClass: "font-serif" },
};

const PublicWeddingWebsite = () => {
  const { slug } = useParams<{ slug: string }>();
  const [site, setSite] = useState<WeddingSite | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    const load = async () => {
      const { data, error } = await supabase
        .from("wedding_websites")
        .select("*")
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle() as any;
      if (!data || error) {
        setNotFound(true);
      } else {
        setSite({
          ...data,
          gallery_images: Array.isArray(data.gallery_images) ? data.gallery_images : [],
          sections: Array.isArray(data.sections) ? data.sections : ["hero", "about", "details", "gallery"],
          registry_items: Array.isArray(data.registry_items) ? data.registry_items : [],
          faq_items: Array.isArray(data.faq_items) ? data.faq_items : [],
          travel_suggestions: Array.isArray(data.travel_suggestions) ? data.travel_suggestions : [],
        });
        if (!data.password) setUnlocked(true);
      }
      setLoading(false);
    };
    load();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Heart className="w-8 h-8 animate-pulse text-primary" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <Heart className="w-12 h-12 text-muted-foreground mx-auto" />
          <h1 className="text-xl font-serif font-bold text-foreground">Wedding Website Not Found</h1>
          <p className="text-muted-foreground">This page may have been removed or the URL is incorrect.</p>
        </div>
      </div>
    );
  }

  if (!site) return null;

  // Password gate
  if (!unlocked && site.password) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border rounded-2xl p-8 w-full max-w-sm text-center space-y-4"
        >
          <Lock className="w-10 h-10 mx-auto text-muted-foreground" />
          <h2 className="text-lg font-serif font-bold">This wedding website is private</h2>
          <p className="text-sm text-muted-foreground">Enter the password to view</p>
          <Input
            type="password"
            placeholder="Password"
            value={passwordInput}
            onChange={(e) => { setPasswordInput(e.target.value); setPasswordError(false); }}
            className={passwordError ? "border-destructive" : ""}
          />
          {passwordError && <p className="text-xs text-destructive">Incorrect password</p>}
          <Button
            className="w-full"
            onClick={() => {
              if (passwordInput === site.password) {
                setUnlocked(true);
              } else {
                setPasswordError(true);
              }
            }}
          >
            Enter
          </Button>
        </motion.div>
      </div>
    );
  }

  const style = templateStyles[site.template] || templateStyles.classic;
  const accent = site.color_accent;
  const sections = site.sections;

  const formatDate = (d: string | null) => {
    if (!d) return null;
    try {
      return new Date(d).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    } catch {
      return d;
    }
  };

  // ─── Section renderers keyed by id ───
  const renderSection = (sectionId: string) => {
    switch (sectionId) {
      case "hero":
        return (
          <section key="hero" className="relative min-h-screen flex items-center justify-center overflow-hidden">
            {site.hero_image_url ? (
              <img src={site.hero_image_url} alt="Hero" className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${accent}33, ${accent}11)` }} />
            )}
            <div className={`absolute inset-0 bg-gradient-to-b ${style.heroOverlay}`} />
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="relative z-10 text-center text-white px-4"
            >
              <p className="text-sm uppercase tracking-[0.3em] mb-4 opacity-80">We're getting married</p>
              <h1 className="text-5xl sm:text-7xl lg:text-8xl font-bold leading-tight">
                {site.couple_names || "Our Wedding"}
              </h1>
              {site.wedding_date && (
                <p className="mt-6 text-lg sm:text-xl opacity-90">{formatDate(site.wedding_date)}</p>
              )}
              {site.venue_name && (
                <p className="mt-2 text-sm opacity-70">{site.venue_name}</p>
              )}
            </motion.div>
            <button
              onClick={() => window.scrollTo({ top: window.innerHeight, behavior: "smooth" })}
              className="absolute bottom-8 left-1/2 -translate-x-1/2 text-white/60 animate-bounce"
            >
              <ChevronDown className="w-8 h-8" />
            </button>
          </section>
        );

      case "about":
        if (!site.about_text) return null;
        return (
          <section key="about" className="py-20 px-4">
            <div className="max-w-2xl mx-auto text-center">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
                <Heart className="w-8 h-8 mx-auto mb-6" style={{ color: accent }} />
                <h2 className="text-3xl sm:text-4xl font-bold mb-8">Our Story</h2>
                <p className="text-lg leading-relaxed opacity-80 whitespace-pre-line">{site.about_text}</p>
              </motion.div>
            </div>
          </section>
        );

      case "details":
        if (!site.wedding_date && !site.venue_name) return null;
        return (
          <section key="details" className={`py-20 px-4 ${style.sectionBg}`}>
            <div className="max-w-3xl mx-auto">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }} className="text-center">
                <h2 className="text-3xl sm:text-4xl font-bold mb-12">Wedding Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                  {site.wedding_date && (
                    <div className="space-y-3">
                      <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto" style={{ backgroundColor: `${accent}20` }}>
                        <Calendar className="w-7 h-7" style={{ color: accent }} />
                      </div>
                      <h3 className="text-xl font-semibold">When</h3>
                      <p className="opacity-80">{formatDate(site.wedding_date)}</p>
                    </div>
                  )}
                  {site.venue_name && (
                    <div className="space-y-3">
                      <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto" style={{ backgroundColor: `${accent}20` }}>
                        <MapPin className="w-7 h-7" style={{ color: accent }} />
                      </div>
                      <h3 className="text-xl font-semibold">Where</h3>
                      <p className="opacity-80">{site.venue_name}</p>
                      {site.venue_address && <p className="text-sm opacity-60">{site.venue_address}</p>}
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          </section>
        );

      case "gallery":
        if (!site.gallery_images.length) return null;
        return (
          <section key="gallery" className="py-20 px-4">
            <div className="max-w-5xl mx-auto">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
                <div className="text-center mb-12">
                  <Camera className="w-8 h-8 mx-auto mb-4" style={{ color: accent }} />
                  <h2 className="text-3xl sm:text-4xl font-bold">Gallery</h2>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {site.gallery_images.map((url, i) => (
                    <motion.button
                      key={i}
                      whileHover={{ scale: 1.02 }}
                      onClick={() => setLightboxImg(url)}
                      className="rounded-xl overflow-hidden aspect-square"
                    >
                      <img src={url} alt={`Gallery ${i + 1}`} className="w-full h-full object-cover" />
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            </div>
          </section>
        );

      case "rsvp":
        if (!site.trip_id) return null;
        return <WeddingRsvpSection key="rsvp" tripId={site.trip_id} accent={accent} sectionBg={style.sectionBg} />;

      case "registry":
        if (!site.registry_items.length) return null;
        return (
          <section key="registry" className={`py-20 px-4 ${style.sectionBg}`}>
            <div className="max-w-2xl mx-auto text-center">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
                <Gift className="w-8 h-8 mx-auto mb-6" style={{ color: accent }} />
                <h2 className="text-3xl sm:text-4xl font-bold mb-4">Registry</h2>
                <p className="opacity-60 mb-10">Your presence is the greatest gift, but if you'd like to celebrate with a present:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {site.registry_items.map((item, i) => (
                    <a
                      key={i}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 px-6 py-4 rounded-xl border-2 transition-all hover:shadow-md"
                      style={{ borderColor: `${accent}40`, backgroundColor: `${accent}08` }}
                    >
                      <span className="font-semibold">{item.name}</span>
                      <ExternalLink className="w-4 h-4 opacity-50" />
                    </a>
                  ))}
                </div>
              </motion.div>
            </div>
          </section>
        );

      case "faq":
        if (!site.faq_items.length) return null;
        return (
          <section key="faq" className="py-20 px-4">
            <div className="max-w-2xl mx-auto">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
                <div className="text-center mb-12">
                  <HelpCircle className="w-8 h-8 mx-auto mb-6" style={{ color: accent }} />
                  <h2 className="text-3xl sm:text-4xl font-bold">FAQ</h2>
                </div>
                <div className="space-y-6">
                  {site.faq_items.map((item, i) => (
                    <div key={i} className="text-left">
                      <h3 className="text-lg font-semibold mb-2">{item.question}</h3>
                      <p className="opacity-70 leading-relaxed whitespace-pre-line">{item.answer}</p>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </section>
        );

      case "travel": {
        if (!site.travel_suggestions.length) return null;
        const categoryIcons: Record<string, React.ReactNode> = {
          dining: <Utensils className="w-5 h-5" style={{ color: accent }} />,
          accommodations: <Hotel className="w-5 h-5" style={{ color: accent }} />,
          activities: <Compass className="w-5 h-5" style={{ color: accent }} />,
          transportation: <MapPin className="w-5 h-5" style={{ color: accent }} />,
          attractions: <Camera className="w-5 h-5" style={{ color: accent }} />,
          other: <Heart className="w-5 h-5" style={{ color: accent }} />,
        };
        const categoryLabels: Record<string, string> = {
          dining: "Dining",
          accommodations: "Accommodations",
          activities: "Activities & Events",
          transportation: "Transportation",
          attractions: "Attractions",
          other: "Other",
        };
        const grouped = site.travel_suggestions.reduce<Record<string, TravelSuggestion[]>>((acc, s) => {
          (acc[s.category] = acc[s.category] || []).push(s);
          return acc;
        }, {});
        return (
          <section key="travel" className={`py-20 px-4 ${style.sectionBg}`}>
            <div className="max-w-3xl mx-auto">
              <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.6 }}>
                <div className="text-center mb-12">
                  <MapPin className="w-8 h-8 mx-auto mb-6" style={{ color: accent }} />
                  <h2 className="text-3xl sm:text-4xl font-bold">Local Suggestions</h2>
                  <p className="mt-3 opacity-60">Our recommendations for making your visit even better</p>
                </div>
                <div className="space-y-10">
                  {Object.entries(grouped).map(([cat, items]) => (
                    <div key={cat}>
                      <div className="flex items-center gap-2 mb-4">
                        {categoryIcons[cat] || categoryIcons.other}
                        <h3 className="text-xl font-semibold">{categoryLabels[cat] || cat}</h3>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {items.map((item, i) => (
                          <div
                            key={i}
                            className="rounded-xl border-2 p-4 space-y-1"
                            style={{ borderColor: `${accent}25`, backgroundColor: `${accent}06` }}
                          >
                            <div className="flex items-center justify-between">
                              <h4 className="font-semibold">{item.name}</h4>
                              {item.url && (
                                <a href={item.url} target="_blank" rel="noopener noreferrer" className="opacity-50 hover:opacity-100 transition-opacity">
                                  <ExternalLink className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                            {item.description && <p className="text-sm opacity-70 whitespace-pre-line">{item.description}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  return (
    <>
      <Helmet>
        <title>{site.couple_names || "Wedding"}</title>
      </Helmet>

      <div className={`min-h-screen ${style.bg} ${style.text} ${style.fontClass}`}>
        {/* Render sections in the order defined by the builder */}
        {sections.map((sectionId) => renderSection(sectionId))}

        {/* Footer */}
        <footer className="py-12 text-center">
          <p className="text-sm opacity-40">
            {site.couple_names} • {site.wedding_date ? formatDate(site.wedding_date) : ""}
          </p>
        </footer>
      </div>

      {/* Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <motion.img
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            src={lightboxImg}
            alt="Full size"
            className="max-w-full max-h-[90vh] object-contain rounded-lg"
          />
        </div>
      )}
    </>
  );
};

export default PublicWeddingWebsite;
