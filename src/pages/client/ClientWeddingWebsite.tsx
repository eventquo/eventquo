import { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import { useClientPortal } from "@/hooks/useClientPortal";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Globe, Paintbrush, Eye, Save, Copy, Share2, Check,
  Upload, Trash2, GripVertical, ExternalLink, Lock,
  Heart, Sparkles, ArrowLeft, Plus, Gift, HelpCircle, MapPin,
} from "lucide-react";
import { motion, AnimatePresence, Reorder } from "framer-motion";

// ─── Template definitions ────────────────────────
const TEMPLATES = [
  { id: "classic", name: "Classic Elegance", desc: "Timeless serif fonts with gold accents", preview: "🏛️", accent: "#c9a96e", font: "serif" },
  { id: "modern", name: "Modern Minimal", desc: "Clean sans-serif with bold typography", preview: "◻️", accent: "#1a1a1a", font: "sans" },
  { id: "garden", name: "Garden Romance", desc: "Soft greens and botanical illustrations", preview: "🌿", accent: "#5b8a5e", font: "serif" },
  { id: "boho", name: "Boho Chic", desc: "Warm earth tones and handwritten feel", preview: "🌾", accent: "#c4956a", font: "cursive" },
  { id: "coastal", name: "Coastal Breeze", desc: "Ocean blues with airy, relaxed vibes", preview: "🌊", accent: "#4a90b8", font: "sans" },
  { id: "glamour", name: "Dark Glamour", desc: "Dark background with dramatic gold details", preview: "✨", accent: "#d4af37", font: "serif" },
];

const FONT_PAIRS = [
  { value: "serif", label: "Playfair + Lato (Classic)" },
  { value: "sans", label: "Inter + DM Sans (Modern)" },
  { value: "cursive", label: "Great Vibes + Montserrat (Romantic)" },
];

const SECTION_OPTIONS = [
  { id: "hero", label: "Hero Banner", required: true },
  { id: "about", label: "Our Story" },
  { id: "details", label: "Wedding Details" },
  { id: "gallery", label: "Photo Gallery" },
  { id: "rsvp", label: "RSVP" },
  { id: "registry", label: "Registry" },
  { id: "faq", label: "FAQ" },
  { id: "travel", label: "Local Suggestions" },
];

interface RegistryItem {
  name: string;
  url: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

const TRAVEL_CATEGORIES = [
  { value: "dining", label: "Dining" },
  { value: "accommodations", label: "Accommodations" },
  { value: "activities", label: "Activities & Events" },
  { value: "transportation", label: "Transportation" },
  { value: "attractions", label: "Attractions" },
  { value: "other", label: "Other" },
];

interface TravelSuggestion {
  category: string;
  name: string;
  description: string;
  url: string;
}

interface WeddingSite {
  id: string;
  slug: string;
  template: string;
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
  is_published: boolean;
  password: string | null;
  trip_id: string | null;
  registry_items: RegistryItem[];
  faq_items: FaqItem[];
  travel_suggestions: TravelSuggestion[];
}

type Step = "pick" | "edit" | "preview";

const ClientWeddingWebsite = () => {
  const { tripId } = useParams<{ tripId: string }>();
  const { clientId, clientIds, loading: ctxLoading } = useClientPortal();
  const [site, setSite] = useState<WeddingSite | null>(null);
  const [fetching, setFetching] = useState(true);
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<Step>("pick");
  const [events, setEvents] = useState<{ id: string; name: string; start_date: string | null; destination: string | null }[]>([]);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Fetch existing site + events
  useEffect(() => {
    if (ctxLoading || !clientId || !tripId) {
      if (!ctxLoading) setFetching(false);
      return;
    }
    const load = async () => {
      // Fetch existing site for this specific event
      const { data: siteData } = await supabase
        .from("wedding_websites")
        .select("*")
        .eq("trip_id", tripId)
        .maybeSingle() as any;

      // Also fetch event info for defaults
      const { data: tripData } = await supabase
        .from("trips")
        .select("id, name, start_date, destination")
        .eq("id", tripId)
        .maybeSingle();

      if (siteData) {
        setSite({
          ...siteData,
          gallery_images: Array.isArray(siteData.gallery_images) ? siteData.gallery_images : [],
          sections: Array.isArray(siteData.sections) ? siteData.sections : ["hero", "about", "details", "gallery", "rsvp"],
          registry_items: Array.isArray(siteData.registry_items) ? siteData.registry_items : [],
          faq_items: Array.isArray(siteData.faq_items) ? siteData.faq_items : [],
          travel_suggestions: Array.isArray(siteData.travel_suggestions) ? siteData.travel_suggestions : [],
        });
        setStep("edit");
      }
      if (tripData) setEvents([tripData as any]);
      setFetching(false);
    };
    load();
  }, [ctxLoading, clientId, tripId]);

  const generateSlug = (names: string) => {
    return names
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "our-wedding";
  };

  const createSite = async (templateId: string) => {
    if (!clientId) return;
    const template = TEMPLATES.find((t) => t.id === templateId)!;
    const slug = generateSlug(`wedding-${Date.now().toString(36)}`);

    // Pull event details if available
    const event = events[0];

    const newSite: any = {
      client_id: clientId,
      slug,
      template: templateId,
      couple_names: "",
      about_text: "",
      wedding_date: event?.start_date || null,
      venue_name: event?.destination || null,
      venue_address: null,
      hero_image_url: null,
      gallery_images: [],
      sections: ["hero", "about", "details", "gallery", "rsvp"],
      color_accent: template.accent,
      font_pair: template.font,
      is_published: false,
      trip_id: event?.id || null,
    };

    // Get org_id
    const { data: clientRec } = await supabase
      .from("clients")
      .select("org_id")
      .eq("id", clientId)
      .maybeSingle();
    if (clientRec?.org_id) newSite.org_id = clientRec.org_id;

    const { data, error } = await supabase
      .from("wedding_websites")
      .insert(newSite)
      .select()
      .single() as any;

    if (error) {
      toast.error("Failed to create wedding website");
      console.error(error);
      return;
    }

    setSite({
      ...data,
      gallery_images: [],
      sections: data.sections || ["hero", "about", "details", "gallery", "rsvp"],
    });
    setStep("edit");
    toast.success("Template selected! Now customize your wedding website.");
  };

  const saveSite = async () => {
    if (!site) return;
    setSaving(true);
    const { error } = await supabase
      .from("wedding_websites")
      .update({
        couple_names: site.couple_names,
        about_text: site.about_text,
        wedding_date: site.wedding_date,
        venue_name: site.venue_name,
        venue_address: site.venue_address,
        hero_image_url: site.hero_image_url,
        gallery_images: site.gallery_images as any,
        sections: site.sections as any,
        color_accent: site.color_accent,
        font_pair: site.font_pair,
        is_published: site.is_published,
        password: site.password,
        slug: site.slug,
        template: site.template,
      trip_id: site.trip_id,
      registry_items: site.registry_items as any,
      faq_items: site.faq_items as any,
      travel_suggestions: site.travel_suggestions as any,
    } as any)
      .eq("id", site.id);
    setSaving(false);
    if (error) {
      toast.error("Failed to save changes");
      console.error(error);
    } else {
      toast.success("Wedding website saved!");
    }
  };

  const uploadImage = async (file: File, type: "hero" | "gallery") => {
    if (!site) return;
    const ext = file.name.split(".").pop();
    const path = `${site.id}/${type}-${Date.now()}.${ext}`;
    const { data: uploadData, error } = await supabase.storage
      .from("wedding-sites")
      .upload(path, file, { upsert: true });
    if (error) {
      toast.error("Upload failed");
      return null;
    }
    const { data: urlData } = supabase.storage.from("wedding-sites").getPublicUrl(uploadData.path);
    return urlData.publicUrl;
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !site) return;
    const url = await uploadImage(file, "hero");
    if (url) {
      setSite({ ...site, hero_image_url: url });
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !site) return;
    const urls: string[] = [];
    for (const file of files) {
      const url = await uploadImage(file, "gallery");
      if (url) urls.push(url);
    }
    setSite({ ...site, gallery_images: [...site.gallery_images, ...urls] });
  };

  const copyLink = () => {
    if (!site) return;
    const url = `${window.location.origin}/w/${site.slug}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Link copied!");
  };

  const shareLink = () => {
    if (!site) return;
    const url = `${window.location.origin}/w/${site.slug}`;
    if (navigator.share) {
      navigator.share({ title: site.couple_names || "Our Wedding", url });
    } else {
      copyLink();
    }
  };

  const pullEventDetails = async () => {
    if (!site?.trip_id) return;
    const { data: trip } = await supabase
      .from("trips")
      .select("name, start_date, destination")
      .eq("id", site.trip_id)
      .maybeSingle();
    if (trip) {
      setSite({
        ...site,
        wedding_date: trip.start_date || site.wedding_date,
        venue_name: trip.destination || site.venue_name,
      });
      toast.success("Event details synced!");
    }
  };

  if (fetching) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  // ─── Template Picker ───────────────────────────
  if (step === "pick") {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-serif font-bold text-foreground flex items-center gap-2">
            <Heart className="w-6 h-6 text-primary" />
            Build Your Wedding Website
          </h1>
          <p className="text-muted-foreground mt-1">Choose a template to get started. You can customize everything later.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {TEMPLATES.map((t) => (
            <motion.button
              key={t.id}
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => createSite(t.id)}
              className="group relative rounded-2xl border-2 border-border hover:border-primary/50 bg-card overflow-hidden text-left transition-colors"
            >
              <div
                className="h-32 flex items-center justify-center text-5xl"
                style={{ background: `linear-gradient(135deg, ${t.accent}22, ${t.accent}11)` }}
              >
                <span className="text-6xl">{t.preview}</span>
              </div>
              <div className="p-4">
                <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">{t.name}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{t.desc}</p>
              </div>
              <div
                className="absolute top-3 right-3 w-5 h-5 rounded-full border-2 border-white shadow-sm"
                style={{ backgroundColor: t.accent }}
              />
            </motion.button>
          ))}
        </div>
      </div>
    );
  }

  if (!site) return null;

  const publicUrl = `${window.location.origin}/w/${site.slug}`;

  // ─── Editor ────────────────────────────────────
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-serif font-bold text-foreground flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            Wedding Website
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Customize your site and share it with guests</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => window.open(publicUrl, "_blank")} className="gap-1.5">
            <Eye className="w-3.5 h-3.5" /> Preview
          </Button>
          <Button size="sm" onClick={saveSite} disabled={saving} className="gap-1.5">
            <Save className="w-3.5 h-3.5" /> {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* Share Link Bar */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex-1 flex items-center gap-2 bg-muted rounded-lg px-3 py-2 min-w-0">
            <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-sm text-foreground truncate font-mono">{publicUrl}</span>
          </div>
          <Button variant="outline" size="sm" onClick={copyLink} className="gap-1.5 shrink-0">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button variant="outline" size="sm" onClick={shareLink} className="gap-1.5 shrink-0">
            <Share2 className="w-3.5 h-3.5" /> Share
          </Button>
        </div>
        <div className="flex items-center gap-4 mt-3">
          <div className="flex items-center gap-2">
            <Switch
              checked={site.is_published}
              onCheckedChange={(v) => setSite({ ...site, is_published: v })}
            />
            <Label className="text-sm">{site.is_published ? "Published" : "Draft"}</Label>
          </div>
          {site.is_published && (
            <div className="flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Optional password"
                value={site.password || ""}
                onChange={(e) => setSite({ ...site, password: e.target.value || null })}
                className="h-8 w-40 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Settings */}
        <div className="lg:col-span-2 space-y-5">
          {/* Template + Design */}
          <section className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-foreground flex items-center gap-2">
              <Paintbrush className="w-4 h-4" /> Design
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Template</Label>
                <Select value={site.template} onValueChange={(v) => setSite({ ...site, template: v })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TEMPLATES.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.preview} {t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Font Pair</Label>
                <Select value={site.font_pair} onValueChange={(v) => setSite({ ...site, font_pair: v })}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FONT_PAIRS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Accent Color</Label>
              <div className="flex items-center gap-2 mt-1">
                <input
                  type="color"
                  value={site.color_accent}
                  onChange={(e) => setSite({ ...site, color_accent: e.target.value })}
                  className="w-10 h-10 rounded-lg border border-border cursor-pointer"
                />
                <Input
                  value={site.color_accent}
                  onChange={(e) => setSite({ ...site, color_accent: e.target.value })}
                  className="w-28 h-10 text-xs font-mono"
                />
              </div>
            </div>
          </section>

          {/* Content */}
          <section className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-foreground flex items-center gap-2">
              <Heart className="w-4 h-4" /> Content
            </h2>
            <div>
              <Label className="text-xs">Couple Names</Label>
              <Input
                placeholder="Emma & James"
                value={site.couple_names}
                onChange={(e) => setSite({ ...site, couple_names: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-xs">URL Slug</Label>
              <div className="flex items-center gap-1 mt-1">
                <span className="text-xs text-muted-foreground">/w/</span>
                <Input
                  value={site.slug}
                  onChange={(e) => setSite({ ...site, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                  className="font-mono text-sm"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">Our Story</Label>
              <Textarea
                placeholder="Tell your love story..."
                value={site.about_text}
                onChange={(e) => setSite({ ...site, about_text: e.target.value })}
                className="mt-1 min-h-[120px]"
              />
            </div>
          </section>

          {/* Wedding Details */}
          <section className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Wedding Details</h2>
              {events.length > 0 && (
                <Button variant="ghost" size="sm" onClick={pullEventDetails} className="text-xs gap-1.5">
                  <ExternalLink className="w-3 h-3" /> Sync from Event
                </Button>
              )}
            </div>
            {events.length > 0 && (
              <div>
                <Label className="text-xs">Linked Event</Label>
                <Select value={site.trip_id || ""} onValueChange={(v) => setSite({ ...site, trip_id: v || null })}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select an event" /></SelectTrigger>
                  <SelectContent>
                    {events.map((ev) => (
                      <SelectItem key={ev.id} value={ev.id}>{ev.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Wedding Date</Label>
                <Input
                  type="date"
                  value={site.wedding_date || ""}
                  onChange={(e) => setSite({ ...site, wedding_date: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Venue Name</Label>
                <Input
                  placeholder="The Grand Ballroom"
                  value={site.venue_name || ""}
                  onChange={(e) => setSite({ ...site, venue_name: e.target.value })}
                  className="mt-1"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">Venue Address</Label>
              <Input
                placeholder="123 Wedding Lane, City, State"
                value={site.venue_address || ""}
                onChange={(e) => setSite({ ...site, venue_address: e.target.value })}
                className="mt-1"
              />
            </div>
          </section>

          {/* Images */}
          <section className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-foreground">Images</h2>
            {/* Hero */}
            <div>
              <Label className="text-xs">Hero Image</Label>
              {site.hero_image_url ? (
                <div className="relative mt-1 rounded-lg overflow-hidden">
                  <img src={site.hero_image_url} alt="Hero" className="w-full h-48 object-cover" />
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute top-2 right-2 h-7 w-7"
                    onClick={() => setSite({ ...site, hero_image_url: null })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ) : (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-1 w-full h-32 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-2 hover:border-primary/50 transition-colors"
                >
                  <Upload className="w-6 h-6 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Upload hero image</span>
                </button>
              )}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleHeroUpload} className="hidden" />
            </div>
            {/* Gallery */}
            <div>
              <Label className="text-xs">Gallery</Label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-1">
                {site.gallery_images.map((url, i) => (
                  <div key={i} className="relative group rounded-lg overflow-hidden">
                    <img src={url} alt={`Gallery ${i + 1}`} className="w-full h-24 object-cover" />
                    <button
                      onClick={() => setSite({ ...site, gallery_images: site.gallery_images.filter((_, j) => j !== i) })}
                      className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Trash2 className="w-4 h-4 text-white" />
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => galleryInputRef.current?.click()}
                  className="h-24 border-2 border-dashed border-border rounded-lg flex items-center justify-center hover:border-primary/50 transition-colors"
                >
                  <Upload className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>
              <input ref={galleryInputRef} type="file" accept="image/*" multiple onChange={handleGalleryUpload} className="hidden" />
            </div>
          </section>

          {/* Registry */}
          {site.sections.includes("registry") && (
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <Gift className="w-4 h-4" /> Registry
                </h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSite({ ...site, registry_items: [...site.registry_items, { name: "", url: "" }] })}
                  className="gap-1.5 text-xs"
                >
                  <Plus className="w-3 h-3" /> Add Link
                </Button>
              </div>
              {site.registry_items.length === 0 && (
                <p className="text-xs text-muted-foreground">Add links to your gift registries (Amazon, Zola, etc.)</p>
              )}
              {site.registry_items.map((item, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <div className="flex-1 space-y-1.5">
                    <Input
                      placeholder="Registry name (e.g., Amazon)"
                      value={item.name}
                      onChange={(e) => {
                        const items = [...site.registry_items];
                        items[i] = { ...items[i], name: e.target.value };
                        setSite({ ...site, registry_items: items });
                      }}
                      className="h-8 text-sm"
                    />
                    <Input
                      placeholder="https://..."
                      value={item.url}
                      onChange={(e) => {
                        const items = [...site.registry_items];
                        items[i] = { ...items[i], url: e.target.value };
                        setSite({ ...site, registry_items: items });
                      }}
                      className="h-8 text-sm"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => setSite({ ...site, registry_items: site.registry_items.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </section>
          )}

          {/* FAQ */}
          {site.sections.includes("faq") && (
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <HelpCircle className="w-4 h-4" /> FAQ
                </h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSite({ ...site, faq_items: [...site.faq_items, { question: "", answer: "" }] })}
                  className="gap-1.5 text-xs"
                >
                  <Plus className="w-3 h-3" /> Add Question
                </Button>
              </div>
              {site.faq_items.length === 0 && (
                <p className="text-xs text-muted-foreground">Add common questions like dress code, parking, accommodation, etc.</p>
              )}
              {site.faq_items.map((item, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <div className="flex-1 space-y-1.5">
                    <Input
                      placeholder="Question"
                      value={item.question}
                      onChange={(e) => {
                        const items = [...site.faq_items];
                        items[i] = { ...items[i], question: e.target.value };
                        setSite({ ...site, faq_items: items });
                      }}
                      className="h-8 text-sm"
                    />
                    <Textarea
                      placeholder="Answer"
                      value={item.answer}
                      onChange={(e) => {
                        const items = [...site.faq_items];
                        items[i] = { ...items[i], answer: e.target.value };
                        setSite({ ...site, faq_items: items });
                      }}
                      className="text-sm min-h-[60px]"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => setSite({ ...site, faq_items: site.faq_items.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </section>
          )}

          {/* Local Suggestions */}
          {site.sections.includes("travel") && (
            <section className="bg-card border border-border rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <MapPin className="w-4 h-4" /> Local Suggestions
                </h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSite({ ...site, travel_suggestions: [...site.travel_suggestions, { category: "dining", name: "", description: "", url: "" }] })}
                  className="gap-1.5 text-xs"
                >
                  <Plus className="w-3 h-3" /> Add Suggestion
                </Button>
              </div>
              {site.travel_suggestions.length === 0 && (
                <p className="text-xs text-muted-foreground">Add local recommendations for your guests — restaurants, hotels, things to do, and more.</p>
              )}
              {site.travel_suggestions.map((item, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <div className="flex-1 space-y-1.5">
                    <Select
                      value={item.category}
                      onValueChange={(v) => {
                        const items = [...site.travel_suggestions];
                        items[i] = { ...items[i], category: v };
                        setSite({ ...site, travel_suggestions: items });
                      }}
                    >
                      <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {TRAVEL_CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="Name (e.g., The Italian Kitchen)"
                      value={item.name}
                      onChange={(e) => {
                        const items = [...site.travel_suggestions];
                        items[i] = { ...items[i], name: e.target.value };
                        setSite({ ...site, travel_suggestions: items });
                      }}
                      className="h-8 text-sm"
                    />
                    <Textarea
                      placeholder="Short description or tips..."
                      value={item.description}
                      onChange={(e) => {
                        const items = [...site.travel_suggestions];
                        items[i] = { ...items[i], description: e.target.value };
                        setSite({ ...site, travel_suggestions: items });
                      }}
                      className="text-sm min-h-[50px]"
                    />
                    <Input
                      placeholder="Website URL (optional)"
                      value={item.url}
                      onChange={(e) => {
                        const items = [...site.travel_suggestions];
                        items[i] = { ...items[i], url: e.target.value };
                        setSite({ ...site, travel_suggestions: items });
                      }}
                      className="h-8 text-sm"
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => setSite({ ...site, travel_suggestions: site.travel_suggestions.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </section>
          )}
        </div>

        {/* Right: Sections Toggle */}
        <div className="space-y-5">
          <section className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-foreground text-sm">Sections</h2>
            <p className="text-xs text-muted-foreground">Toggle sections on/off and drag to reorder.</p>
            <Reorder.Group
              axis="y"
              values={site.sections}
              onReorder={(newOrder) => setSite({ ...site, sections: newOrder })}
              className="space-y-2"
            >
              {site.sections.map((secId) => {
                const sec = SECTION_OPTIONS.find((s) => s.id === secId);
                if (!sec) return null;
                return (
                  <Reorder.Item
                    key={secId}
                    value={secId}
                    className="flex items-center justify-between py-2 px-3 rounded-lg bg-muted/50 cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2">
                      <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm">{sec.label}</span>
                    </div>
                    {!sec.required && (
                      <button
                        onClick={() => setSite({ ...site, sections: site.sections.filter((s) => s !== secId) })}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </Reorder.Item>
                );
              })}
            </Reorder.Group>

            {/* Add sections not yet enabled */}
            {SECTION_OPTIONS.filter((s) => !site.sections.includes(s.id)).length > 0 && (
              <div className="pt-2 border-t border-border space-y-1">
                <p className="text-xs text-muted-foreground">Add section:</p>
                <div className="flex flex-wrap gap-1.5">
                  {SECTION_OPTIONS.filter((s) => !site.sections.includes(s.id)).map((sec) => (
                    <button
                      key={sec.id}
                      onClick={() => setSite({ ...site, sections: [...site.sections, sec.id] })}
                      className="text-xs px-2.5 py-1 rounded-full border border-border bg-background hover:bg-muted transition-colors"
                    >
                      + {sec.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Quick change template */}
          <section className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-foreground text-sm">Change Template</h2>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSite({ ...site, template: t.id, color_accent: t.accent, font_pair: t.font })}
                  className={`p-2 rounded-lg border-2 text-center transition-colors ${
                    site.template === t.id
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/30"
                  }`}
                >
                  <span className="text-2xl">{t.preview}</span>
                  <p className="text-[10px] mt-1 text-muted-foreground truncate">{t.name}</p>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default ClientWeddingWebsite;
