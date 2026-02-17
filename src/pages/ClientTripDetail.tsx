import { useEffect, useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ArrowLeft, MapPin, Clock, ExternalLink, Download, Loader2, Bell, AlertTriangle, RefreshCw, Info, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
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
}

interface TripUpdate {
  id: string;
  title: string;
  content: string | null;
  created_at: string;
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

const NOTE_STYLE: Record<string, { icon: typeof AlertTriangle; color: string; textColor: string }> = {
  important: { icon: AlertTriangle, color: "border-l-destructive", textColor: "text-destructive" },
  update: { icon: RefreshCw, color: "border-l-accent", textColor: "text-accent" },
  general: { icon: Info, color: "border-l-muted-foreground", textColor: "text-muted-foreground" },
};

const ClientTripDetail = () => {
  const { tripId } = useParams();
  const { user, loading } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [tripUpdates, setTripUpdates] = useState<TripUpdate[]>([]);
  const [itemNotes, setItemNotes] = useState<Record<string, ItemNote[]>>({});
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!tripId) return;
    const fetch = async () => {
      const { data: t } = await supabase.from("trips").select("*").eq("id", tripId).maybeSingle();
      setTrip(t as Trip | null);
      const [{ data: i }, { data: u }] = await Promise.all([
        supabase.from("itinerary_items").select("*").eq("trip_id", tripId).order("item_date").order("sort_order"),
        supabase.from("trip_updates").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
      ]);
      const itemsData = (i as ItineraryItem[]) || [];
      setItems(itemsData);
      setTripUpdates((u as TripUpdate[]) || []);

      // Fetch notes for items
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
    };
    fetch();
  }, [tripId]);

  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;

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

  const downloadPdf = async () => {
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-itinerary-pdf", {
        body: { tripId },
      });
      if (error) throw error;
      // Open HTML in new window for printing as PDF
      const html = data.html || atob(data.pdf);
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
        setTimeout(() => printWindow.print(), 500);
      }
    } catch (e) {
      console.error("PDF generation failed:", e);
    }
    setGenerating(false);
  };

  if (!trip) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;

  return (
    <>
      <Helmet>
        <title>{trip.name} | The Itinerary Assistant</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />
      <main className="pt-28 pb-24 min-h-screen bg-cream">
        <div className="container mx-auto px-6 max-w-3xl">
          <Link to="/my-trips" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-6">
            <ArrowLeft className="w-4 h-4" /> My Trips
          </Link>

          <div className="bg-background border border-border rounded-sm p-6 mb-6">
            <div className="flex items-start justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-3xl font-serif font-medium text-foreground">{trip.name}</h1>
                {trip.destination && <p className="text-muted-foreground mt-1">{trip.destination}</p>}
                {trip.start_date && (
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}
                  </p>
                )}
              </div>
              <Button onClick={downloadPdf} disabled={generating} variant="outline" className="gap-2">
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download PDF
              </Button>
            </div>
          </div>

          {/* Trip Updates */}
          {tripUpdates.length > 0 && (
            <div className="mb-6">
              <h2 className="text-xs font-sans font-semibold tracking-widest uppercase text-accent mb-3 flex items-center gap-2">
                <Bell className="w-4 h-4" /> Updates
              </h2>
              <div className="space-y-3">
                {tripUpdates.map((u) => (
                  <div key={u.id} className="bg-background border border-border rounded-sm p-4">
                    <h4 className="font-sans font-medium text-foreground">{u.title}</h4>
                    {u.content && <p className="text-sm text-muted-foreground mt-1">{u.content}</p>}
                    <p className="text-xs text-muted-foreground mt-2">
                      {new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-12">
              Your itinerary is being crafted — check back soon!
            </p>
          ) : (
            <div className="space-y-8">
              {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dateItems]) => (
                <div key={date}>
                  <h3 className="text-xs font-sans font-semibold tracking-widest uppercase text-accent mb-4">
                    {date === "Unscheduled" ? date : new Date(date + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                  </h3>
                  <div className="space-y-3">
                    {dateItems.map((item) => {
                      const mapsUrl = getMapsUrl(item);
                      return (
                        <div key={item.id} className="bg-background border border-border rounded-sm p-5">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                              {item.category}
                            </span>
                            {item.start_time && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {item.start_time.slice(0, 5)}{item.end_time ? ` – ${item.end_time.slice(0, 5)}` : ""}
                              </span>
                            )}
                          </div>
                          <h4 className="text-lg font-serif font-medium text-foreground">{item.title}</h4>
                          {item.description && <p className="text-sm text-muted-foreground mt-1">{item.description}</p>}
                          {item.location_name && (
                            <p className="text-sm text-muted-foreground flex items-center gap-1 mt-2">
                              <MapPin className="w-4 h-4 text-accent" />
                              {mapsUrl ? (
                                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent flex items-center gap-1 underline underline-offset-2">
                                  {item.location_name} <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : item.location_name}
                            </p>
                          )}
                          {item.confirmation_number && (
                            <p className="text-xs text-muted-foreground mt-2 bg-muted px-3 py-1.5 rounded-sm inline-block">
                              Confirmation: {item.confirmation_number}
                            </p>
                          )}
                          
                          {/* Item Notes */}
                          {(itemNotes[item.id] || []).length > 0 && (
                            <div className="mt-3 space-y-2">
                              {(itemNotes[item.id] || []).map((note) => {
                                const style = NOTE_STYLE[note.note_type] || NOTE_STYLE.general;
                                const NoteIcon = style.icon;
                                return (
                                  <div
                                    key={note.id}
                                    className={`border-l-4 ${style.color} bg-muted/50 rounded-r-sm px-3 py-2`}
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
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
};

export default ClientTripDetail;
