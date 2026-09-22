import { useEffect, useState, useMemo } from "react";
import { useParams, Link, Navigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Loader2, ArrowLeft, MapPin, Clock, Calendar, CalendarDays, ExternalLink, Mail, Phone, Building2, AlertTriangle, RefreshCw, Info, Paperclip, Check, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import tripHeroBg from "@/assets/trip-hero-bg.jpg";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  org_id: string | null;
  cover_photo_url?: string | null;
}

interface ItineraryItem {
  id: string;
  item_date: string | null;
  start_time: string | null;
  end_time: string | null;
  title: string;
  description: string | null;
  location_name: string | null;
  location_address: string | null;
  location_lat: number | null;
  location_lng: number | null;
  category: string;
  confirmation_number: string | null;
  notes: string | null;
  vendor_id: string | null;
}

interface ItemNote {
  id: string;
  item_id: string;
  note_type: "important" | "update" | "general";
  content: string;
  file_url: string | null;
  file_name: string | null;
  created_at: string;
}

interface PlannerInfo {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company_slogan: string | null;
}

const CATEGORY_ICONS: Record<string, string> = {
  dining: "🍽️",
  activity: "🎯",
  transport: "🚗",
  accommodation: "🏨",
  other: "📌",
};

const NOTE_STYLE: Record<string, { icon: typeof AlertTriangle; color: string; textColor: string; bg: string }> = {
  important: { icon: AlertTriangle, color: "border-l-destructive", textColor: "text-destructive", bg: "bg-destructive/5" },
  update: { icon: RefreshCw, color: "border-l-accent", textColor: "text-accent", bg: "bg-accent/5" },
  general: { icon: Info, color: "border-l-muted-foreground", textColor: "text-muted-foreground", bg: "bg-muted/50" },
};

const useCountdown = (targetDate: string | null) => {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);
  return useMemo(() => {
    if (!targetDate) return null;
    const target = new Date(targetDate + "T00:00:00");
    const diff = target.getTime() - now.getTime();
    if (diff <= 0) return { days: 0, hours: 0, label: "The event is here!" };
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    return { days, hours, label: days === 0 ? "Today!" : `${days} day${days !== 1 ? "s" : ""} to go` };
  }, [targetDate, now]);
};

const VendorEventDetail = () => {
  const { tripId } = useParams();
  const { user, role, loading } = useAuth();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "true" && (role === "admin" || role === "super_admin");
  const previewVendorId = isPreview ? searchParams.get("vendorId") : null;
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [itemNotes, setItemNotes] = useState<Record<string, ItemNote[]>>({});
  const [planner, setPlanner] = useState<PlannerInfo | null>(null);
  const [orgName, setOrgName] = useState("");
  const [vendorIds, setVendorIds] = useState<string[]>([]);
  const [fetching, setFetching] = useState(true);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const countdown = useCountdown(trip?.start_date ?? null);

  useEffect(() => {
    if (!user || !tripId) return;
    if (!isPreview && role !== "vendor") return;
    const fetchAll = async () => {
      // Get vendor IDs
      if (isPreview && previewVendorId) {
        setVendorIds([previewVendorId]);
      } else {
        const { data: vRecords } = await supabase.from("vendors").select("id").eq("user_id", user.id);
        const vIds = (vRecords || []).map((v) => v.id);
        setVendorIds(vIds);
      }

      // Fetch trip
      const { data: t } = await supabase.from("trips").select("id, name, destination, start_date, end_date, status, org_id, cover_photo_url").eq("id", tripId).maybeSingle();
      setTrip(t as Trip | null);

      // Fetch itinerary items
      const { data: i } = await supabase
        .from("itinerary_items")
        .select("*")
        .eq("trip_id", tripId)
        .order("item_date")
        .order("sort_order");
      const itemsData = (i as ItineraryItem[]) || [];
      setItems(itemsData);

      // Fetch item notes
      if (itemsData.length > 0) {
        const itemIds = itemsData.map(item => item.id);
        const { data: allNotes } = await (supabase
          .from("itinerary_item_notes" as any)
          .select("*")
          .in("item_id", itemIds)
          .order("created_at", { ascending: true }) as any);
        const notesMap: Record<string, ItemNote[]> = {};
        ((allNotes as ItemNote[]) || []).forEach((n) => {
          if (!notesMap[n.item_id]) notesMap[n.item_id] = [];
          notesMap[n.item_id].push(n);
        });
        setItemNotes(notesMap);
      }

      // Get planner info
      if (t?.org_id) {
        const { data: org } = await supabase.from("organizations").select("name, owner_id").eq("id", t.org_id).maybeSingle();
        if (org) {
          setOrgName(org.name);
          const { data: profile } = await supabase.from("profiles").select("first_name, last_name, email, phone, company_slogan").eq("id", org.owner_id).maybeSingle();
          setPlanner(profile as PlannerInfo | null);
        }
      }

      setFetching(false);
    };
    fetchAll();
  }, [user, tripId, role, isPreview, previewVendorId]);

  if (loading || fetching) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );
  if (!user) return <Navigate to="/auth" replace />;
  if (!isPreview && role !== "vendor") return <Navigate to="/dashboard" replace />;
  if (!trip) return (
    <div className="min-h-screen flex items-center justify-center bg-cream">
      <p className="text-muted-foreground">Event not found.</p>
    </div>
  );

  const getMapsUrl = (item: ItineraryItem) => {
    if (item.location_lat && item.location_lng) return `https://www.google.com/maps?q=${item.location_lat},${item.location_lng}`;
    if (item.location_address) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_address)}`;
    if (item.location_name) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_name)}`;
    return null;
  };

  const grouped = items.reduce<Record<string, ItineraryItem[]>>((acc, item) => {
    const key = item.item_date || "Unscheduled";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  const formattedDates = trip.start_date
    ? `${new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })}${trip.end_date ? ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : `, ${new Date(trip.start_date + "T00:00:00").getFullYear()}`}`
    : null;

  return (
    <>
      <Helmet>
        <title>{trip.name} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />

      {/* Hero Section - matching client style */}
      <section className="relative h-[50vh] min-h-[380px] flex items-end overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${trip.cover_photo_url || tripHeroBg})` }}
        />
        <div className="absolute inset-0 bg-navy-dark/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-dark via-navy-dark/40 to-transparent" />

        <div className="relative z-10 container mx-auto px-6 pb-12 max-w-4xl">
          <Link to="/company-portal" className="text-cream/70 hover:text-cream text-sm flex items-center gap-1 mb-4">
            <ArrowLeft className="w-4 h-4" /> Back to My Events
          </Link>
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <p className="text-xs font-sans font-semibold tracking-[0.3em] uppercase text-[hsl(var(--gold-light))] mb-3">
              Event Details
            </p>
            <h1 className="text-4xl md:text-5xl font-serif font-medium text-white mb-3 leading-tight">
              {trip.name}
            </h1>
            {trip.destination && (
              <p className="text-lg text-white/80 flex items-center gap-2 mb-1">
                <MapPin className="w-5 h-5 text-[hsl(var(--gold))]" /> {trip.destination}
              </p>
            )}
            {formattedDates && (
              <p className="text-white/70 flex items-center gap-2 font-sans">
                <CalendarDays className="w-4 h-4" /> {formattedDates}
              </p>
            )}
            {trip.status === "editing" && (
              <span className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 bg-amber-500/20 border border-amber-400/30 text-amber-200 font-sans text-xs font-semibold tracking-widest uppercase rounded-full">
                Being Updated
              </span>
            )}
            {trip.status === "complete" && (
              <span className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 bg-green-500/20 border border-green-400/30 text-green-200 font-sans text-xs font-semibold tracking-widest uppercase rounded-full">
                <Check className="w-3 h-3" /> Complete
              </span>
            )}

            {/* Countdown */}
            {countdown && countdown.days > 0 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.4, duration: 0.5 }}
                className="mt-6 inline-flex items-center gap-6 bg-white/10 backdrop-blur-md border border-white/20 rounded-sm px-8 py-4"
              >
                <div className="text-center">
                  <span className="text-3xl md:text-4xl font-serif font-medium text-white">{countdown.days}</span>
                  <p className="text-[10px] font-sans tracking-widest uppercase text-white/60 mt-1">Days</p>
                </div>
                <div className="w-px h-10 bg-white/20" />
                <div className="text-center">
                  <span className="text-3xl md:text-4xl font-serif font-medium text-white">{countdown.hours}</span>
                  <p className="text-[10px] font-sans tracking-widest uppercase text-white/60 mt-1">Hours</p>
                </div>
                <div className="w-px h-10 bg-white/20" />
                <p className="font-sans text-sm text-[hsl(var(--gold-light))] tracking-wide">{countdown.label}</p>
              </motion.div>
            )}
          </motion.div>
        </div>
      </section>

      <main className="pb-24 bg-[hsl(var(--cream))]">
        <div className="container mx-auto px-6 max-w-3xl">
          {/* Planner contact info */}
          {planner && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="py-10"
            >
              <h2 className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4 flex items-center gap-2">
                <Building2 className="w-4 h-4" /> Event Planner
              </h2>
              <div className="bg-background border border-border rounded-sm p-6">
                <p className="font-serif font-medium text-foreground text-lg">
                  {planner.first_name} {planner.last_name}
                </p>
                {orgName && (
                  <p className="text-sm text-muted-foreground mt-1">{orgName}</p>
                )}
                <div className="flex flex-wrap gap-4 mt-3">
                  {planner.email && (
                    <a href={`mailto:${planner.email}`} className="text-sm text-accent hover:underline flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" /> {planner.email}
                    </a>
                  )}
                  {planner.phone && (
                    <a href={`tel:${planner.phone}`} className="text-sm text-muted-foreground flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" /> {planner.phone}
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* Itinerary */}
          <div id="itinerary" className="pt-4">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-2xl font-serif font-medium text-foreground">Event Itinerary</h2>
                <p className="text-sm text-muted-foreground mt-1 font-sans">Your assigned items are highlighted.</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                disabled={generatingPdf}
                onClick={async () => {
                  setGeneratingPdf(true);
                  const printWindow = window.open("", "_blank");
                  if (printWindow) {
                    printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:#666'>Generating your itinerary PDF…</p></body></html>");
                  }
                  try {
                    const vid = vendorIds[0] || undefined;
                    const { data, error } = await supabase.functions.invoke("generate-itinerary-pdf", {
                      body: { tripId, vendorId: vid, audience: "vendor" },
                    });
                    if (error) throw error;
                    const html = data.html;
                    if (printWindow) {
                      printWindow.document.open();
                      printWindow.document.write(html);
                      printWindow.document.close();
                    }
                  } catch (e) {
                    console.error("PDF generation failed:", e);
                    if (printWindow) {
                      printWindow.document.open();
                      printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:red'>Failed to generate PDF. Please try again.</p></body></html>");
                      printWindow.document.close();
                    }
                  } finally {
                    setGeneratingPdf(false);
                  }
                }}
              >
                {generatingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                PDF
              </Button>
            </div>

            {items.length === 0 ? (
              <div className="text-center py-20 bg-background border border-border rounded-sm">
                <p className="text-lg font-serif text-muted-foreground mb-2">Itinerary is being prepared</p>
                <p className="text-sm text-muted-foreground font-sans">Check back soon — the event planner is finalizing the details.</p>
              </div>
            ) : (
              <div className="space-y-10">
                {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dateItems], dateIdx) => (
                  <motion.div
                    key={date}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 * dateIdx }}
                  >
                    {/* Date header */}
                    <div className="flex items-center gap-4 mb-5">
                      <div className="bg-primary text-primary-foreground rounded-sm px-4 py-2 text-center min-w-[60px]">
                        {date === "Unscheduled" ? (
                          <span className="text-xs font-sans font-semibold tracking-widest uppercase">TBD</span>
                        ) : (
                          <>
                            <span className="text-2xl font-serif font-medium block leading-none">
                              {new Date(date + "T00:00:00").getDate()}
                            </span>
                            <span className="text-[10px] font-sans tracking-widest uppercase">
                              {new Date(date + "T00:00:00").toLocaleDateString("en-US", { month: "short" })}
                            </span>
                          </>
                        )}
                      </div>
                      <div>
                        <h3 className="font-serif font-medium text-foreground text-lg">
                          {date === "Unscheduled" ? "Unscheduled" : new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long" })}
                        </h3>
                        {date !== "Unscheduled" && (
                          <p className="text-xs text-muted-foreground font-sans">
                            {new Date(date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                          </p>
                        )}
                      </div>
                      <div className="flex-1 h-px bg-border" />
                    </div>

                    {/* Items */}
                    <div className="space-y-4 ml-2 pl-8 border-l-2 border-border">
                      {dateItems.map((item, itemIdx) => {
                        const mapsUrl = getMapsUrl(item);
                        const notes = itemNotes[item.id] || [];
                        const emoji = CATEGORY_ICONS[item.category] || "📌";
                        const isAssignedToMe = vendorIds.includes(item.vendor_id || "");

                        return (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.05 * itemIdx + 0.1 * dateIdx }}
                            className={`relative bg-background border rounded-sm shadow-sm overflow-hidden hover:shadow-md transition-shadow ${
                              isAssignedToMe ? "border-accent border-l-4 border-l-accent" : "border-border"
                            }`}
                          >
                            {/* Timeline dot */}
                            <div className="absolute -left-[calc(2rem+5px)] top-6 w-2.5 h-2.5 rounded-full bg-accent border-2 border-background" />

                            <div className="p-5">
                              {/* Category & time & assignment */}
                              <div className="flex items-center gap-2 mb-2 flex-wrap">
                                <span className="text-sm">{emoji}</span>
                                <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                                  {item.category}
                                </span>
                                {item.start_time && (
                                  <span className="text-xs text-muted-foreground flex items-center gap-1 font-sans">
                                    <Clock className="w-3 h-3" />
                                    {item.start_time.slice(0, 5)}{item.end_time ? ` – ${item.end_time.slice(0, 5)}` : ""}
                                  </span>
                                )}
                                {isAssignedToMe && (
                                  <span className="text-[10px] font-sans font-semibold tracking-widest uppercase px-2 py-0.5 bg-accent/20 text-accent rounded-full">
                                    Your Assignment
                                  </span>
                                )}
                              </div>

                              <h4 className="text-lg font-serif font-medium text-foreground">{item.title}</h4>
                              {item.description && <p className="text-sm text-muted-foreground mt-1">{item.description}</p>}

                              {item.location_name && (
                                <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-2">
                                  <MapPin className="w-4 h-4 text-accent shrink-0" />
                                  {mapsUrl ? (
                                    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent flex items-center gap-1 underline underline-offset-2 decoration-accent/30">
                                      {item.location_name} <ExternalLink className="w-3 h-3" />
                                    </a>
                                  ) : item.location_name}
                                </p>
                              )}

                              {item.confirmation_number && (
                                <div className="mt-3 inline-flex items-center gap-2 text-xs text-muted-foreground bg-muted px-3 py-1.5 rounded-sm font-sans">
                                  <span className="font-semibold tracking-wide uppercase">Confirmation:</span> {item.confirmation_number}
                                </div>
                              )}

                              {/* Item Notes */}
                              {notes.length > 0 && (
                                <div className="mt-4 space-y-2">
                                  {notes.map((note) => {
                                    const style = NOTE_STYLE[note.note_type] || NOTE_STYLE.general;
                                    const NoteIcon = style.icon;
                                    return (
                                      <div
                                        key={note.id}
                                        className={`border-l-4 ${style.color} ${style.bg} rounded-r-sm px-3 py-2.5`}
                                      >
                                        <div className="flex items-start gap-2">
                                          <NoteIcon className={`w-4 h-4 mt-0.5 shrink-0 ${style.textColor}`} />
                                          <div>
                                            <span className={`text-[10px] font-bold tracking-widest uppercase ${style.textColor}`}>
                                              {note.note_type}
                                            </span>
                                            <p className="text-sm text-foreground mt-0.5 whitespace-pre-wrap">{note.content}</p>
                                            {note.file_url && (
                                              <a
                                                href={note.file_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-xs text-accent hover:underline mt-1"
                                              >
                                                <Paperclip className="w-3 h-3" /> {note.file_name || "Attachment"}
                                              </a>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default VendorEventDetail;
