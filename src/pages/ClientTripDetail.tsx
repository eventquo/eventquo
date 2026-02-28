import { useEffect, useState, useMemo } from "react";
import { useParams, Navigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { MapPin, Clock, ExternalLink, Download, Loader2, Bell, CalendarDays, ArrowDown, Check, FileText, Mail, Users, Phone, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { motion } from "framer-motion";
import tripHeroBg from "@/assets/trip-hero-bg.jpg";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  cover_photo_url?: string | null;
}

interface TripUpdate {
  id: string;
  title: string;
  content: string | null;
  created_at: string;
}

interface TripFile {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  created_at: string;
}

interface Payment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  package_type: string | null;
  created_at: string;
  due_date: string | null;
}

interface TripVendorWithDetails {
  id: string;
  vendor_id: string;
  vendors: {
    name: string;
    email: string | null;
    phone: string | null;
    category: string | null;
    vendor_type: string;
  } | null;
}

interface ItineraryBlock {
  id: string;
  trip_id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  item_date: string | null;
  location_name: string | null;
  location_vendor_id: string | null;
  sort_order: number;
}

interface BlockEvent {
  id: string;
  block_id: string;
  title: string;
  description: string | null;
  start_time: string | null;
  vendor_id: string | null;
  sort_order: number;
  notes: string | null;
  confirmation_number: string | null;
}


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
    if (diff <= 0) return { days: 0, hours: 0, label: "Your trip is here!" };
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    return { days, hours, label: days === 0 ? "Today!" : `${days} day${days !== 1 ? "s" : ""} to go` };
  }, [targetDate, now]);
};

const ADD_ONS = [
  { id: "accommodation", label: "Accommodation Sourcing", price: 300, description: "We'll find and book the perfect stay for your trip." },
  { id: "transportation", label: "Transportation Sourcing", price: 300, description: "We'll arrange all ground transport, transfers, and rentals." },
  { id: "extra_days", label: "Extra Days", price: 95, description: "Extend your itinerary planning by additional days.", unit: "/day" },
  { id: "extra_people", label: "Extra People", price: 15, description: "Add more guests to your itinerary planning.", unit: "/guest" },
];

const AddOnsDialog = ({ trigger, tripId }: { trigger: React.ReactNode; tripId: string }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const toggle = (id: string) => {
    setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
    if (!quantities[id]) setQuantities((q) => ({ ...q, [id]: 1 }));
  };
  const setQty = (id: string, val: number) => setQuantities((q) => ({ ...q, [id]: Math.max(1, val) }));
  const total = ADD_ONS.filter((a) => selected.includes(a.id)).reduce((s, a) => s + a.price * (quantities[a.id] || 1), 0);

  const handleCheckout = async () => {
    setLoading(true);
    try {
      const qtyMap: Record<string, number> = {};
      selected.forEach((id) => { qtyMap[id] = quantities[id] || 1; });
      const { data, error } = await supabase.functions.invoke("create-addon-checkout", {
        body: { addonIds: selected, tripId, quantities: qtyMap },
      });
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
      }
    } catch (e: any) {
      console.error("Checkout error:", e);
      toast.error("Something went wrong. Please try again.");
    }
    setLoading(false);
  };

  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Add Services to Your Trip</DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">Enhance your experience with these optional add-ons.</p>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          {ADD_ONS.map((addon) => {
            const isSelected = selected.includes(addon.id);
            const hasUnit = !!(addon as any).unit;
            const qty = quantities[addon.id] || 1;
            return (
              <div key={addon.id}>
                <button
                  onClick={() => toggle(addon.id)}
                  className={`w-full text-left p-4 rounded-sm border-2 transition-all ${
                    isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-sans font-semibold text-foreground">{addon.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-accent">${addon.price} CAD{hasUnit ? (addon as any).unit : ""}</span>
                      {isSelected && <Check className="w-4 h-4 text-accent" />}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{addon.description}</p>
                </button>
                {isSelected && hasUnit && (
                  <div className="flex items-center gap-3 mt-2 ml-4">
                    <label className="text-xs font-sans text-muted-foreground">Quantity:</label>
                    <button onClick={() => setQty(addon.id, qty - 1)} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                    <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                    <button onClick={() => setQty(addon.id, qty + 1)} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                    <span className="text-xs text-muted-foreground ml-auto">${addon.price * qty} CAD</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {selected.length > 0 && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-sans font-semibold text-foreground">Total</span>
              <span className="text-lg font-semibold text-accent">${total} CAD</span>
            </div>
            <Button
              onClick={handleCheckout}
              disabled={loading}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {loading ? "Redirecting to checkout…" : "Proceed to Payment"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

const ClientTripDetail = () => {
  const { tripId } = useParams();
  const [searchParams] = useSearchParams();
  const { user, loading } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [tripUpdates, setTripUpdates] = useState<TripUpdate[]>([]);
  const [tripFiles, setTripFiles] = useState<TripFile[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [generating, setGenerating] = useState(false);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [tripVendors, setTripVendors] = useState<TripVendorWithDetails[]>([]);
  const [blocks, setBlocks] = useState<ItineraryBlock[]>([]);
  const [blockEvents, setBlockEvents] = useState<BlockEvent[]>([]);
  const [vendorMap, setVendorMap] = useState<Record<string, string>>({});
  const countdown = useCountdown(trip?.start_date ?? null);

  // Show success toast if returning from add-on checkout
  useEffect(() => {
    if (searchParams.get("addon_success") === "true") {
      toast.success("Add-ons purchased successfully! Your planner will be in touch.");
      window.history.replaceState({}, "", window.location.pathname);
    }
    if (searchParams.get("payment_success") === "true") {
      toast.success("Payment received — thank you!");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!tripId) return;
    const fetchAll = async () => {
      const { data: t } = await supabase.from("trips").select("*").eq("id", tripId).maybeSingle();
      setTrip(t as Trip | null);
      const [{ data: u }, { data: f }] = await Promise.all([
        supabase.from("trip_updates").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
        supabase.from("trip_files").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }),
      ]);
      setTripUpdates((u as TripUpdate[]) || []);
      setTripFiles((f as TripFile[]) || []);

      // Fetch payments, vendors, blocks, and block events
      const [{ data: p }, { data: tv }, { data: ib }, { data: be }] = await Promise.all([
        supabase.from("payments").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }),
        supabase.from("trip_vendors").select("id, vendor_id, vendors(name, email, phone, category, vendor_type)").eq("trip_id", tripId),
        supabase.from("itinerary_blocks").select("*").eq("trip_id", tripId).order("sort_order"),
        supabase.from("block_events").select("*, itinerary_blocks!inner(trip_id)").eq("itinerary_blocks.trip_id", tripId).order("sort_order"),
      ]);
      setPayments((p as Payment[]) || []);
      const tvData = (tv as unknown as TripVendorWithDetails[]) || [];
      setTripVendors(tvData);
      setBlocks((ib as unknown as ItineraryBlock[]) || []);
      setBlockEvents(((be as unknown as any[]) || []).map(({ itinerary_blocks: _, ...rest }) => rest as BlockEvent));

      // Build vendor name map
      const vMap: Record<string, string> = {};
      tvData.forEach((item) => { if (item.vendors) vMap[item.vendor_id] = item.vendors.name; });
      setVendorMap(vMap);
    };
    fetchAll();
  }, [tripId]);

  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;




  const downloadPdf = async () => {
    setGenerating(true);
    // Open window synchronously to avoid popup blocker
    const printWindow = window.open("", "_blank");
    if (printWindow) {
      printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:#666'>Generating your itinerary PDF…</p></body></html>");
    }
    try {
      const { data, error } = await supabase.functions.invoke("generate-itinerary-pdf", { body: { tripId } });
      if (error) throw error;
      const html = data.html || atob(data.pdf);
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        setTimeout(() => printWindow.print(), 500);
      }
    } catch (e) {
      console.error("PDF generation failed:", e);
      if (printWindow) {
        printWindow.document.open();
        printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:red'>Failed to generate PDF. Please try again.</p></body></html>");
        printWindow.document.close();
      }
    }
    setGenerating(false);
  };

  if (!trip) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  if (trip.status === "draft") return <Navigate to="/portal" replace />;

  const formattedDates = trip.start_date
    ? `${new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })}${trip.end_date ? ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : `, ${new Date(trip.start_date + "T00:00:00").getFullYear()}`}`
    : null;

  return (
    <>
      <Helmet>
        <title>{trip.name} | The Itinerary Assistant</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      {/* Hero Section */}
      <section className="relative h-[70vh] min-h-[500px] flex items-end overflow-hidden -m-3 sm:-m-6 lg:-m-8 mb-0">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${trip.cover_photo_url || tripHeroBg})` }}
        />
        <div className="absolute inset-0 bg-navy-dark/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-dark via-navy-dark/40 to-transparent" />

        <div className="relative z-10 container mx-auto px-6 pb-12 max-w-4xl">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <p className="text-xs font-sans font-semibold tracking-[0.3em] uppercase text-[hsl(var(--gold-light))] mb-3">
              Your Upcoming Experience
            </p>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-serif font-medium text-white mb-3 leading-tight">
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
            {countdown && countdown.days === 0 && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.4 }}
                className="mt-6 text-lg font-serif text-[hsl(var(--gold))] italic"
              >
                ✨ {countdown.label}
              </motion.p>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap gap-3 mt-8">
              <a
                href="#itinerary"
                className="inline-flex items-center gap-2 px-6 py-3 bg-[hsl(var(--gold))] text-[hsl(var(--navy-dark))] font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-[hsl(var(--gold-light))] transition-colors"
              >
                <ArrowDown className="w-4 h-4" /> View My Itinerary
              </a>
              <Button
                onClick={downloadPdf}
                disabled={generating}
                variant="ghost"
                className="text-white/70 hover:text-white hover:bg-white/10 gap-2"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Download PDF
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      <main className="pb-24 bg-[hsl(var(--cream))]">
        <div className="container mx-auto px-6 max-w-3xl">

          {/* Trip Updates */}
          {tripUpdates.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="py-10"
            >
              <h2 className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4 flex items-center gap-2">
                <Bell className="w-4 h-4" /> Latest Updates
              </h2>
              <div className="space-y-3">
                {tripUpdates.map((u) => (
                  <div key={u.id} className="bg-background border border-border rounded-sm p-5 shadow-sm">
                    <h4 className="font-sans font-medium text-foreground">{u.title}</h4>
                    {u.content && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{u.content}</p>}
                    <p className="text-xs text-muted-foreground mt-2">
                      {new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Trip Documents */}
          {tripFiles.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="py-10"
            >
              <h2 className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4 flex items-center gap-2">
                <FileText className="w-4 h-4" /> Trip Documents
              </h2>
              <div className="space-y-2">
                {tripFiles.map((file) => {
                  const url = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/itinerary-files/${file.file_path}`;
                  const sizeLabel = file.file_size
                    ? file.file_size > 1048576
                      ? `${(file.file_size / 1048576).toFixed(1)} MB`
                      : `${Math.round(file.file_size / 1024)} KB`
                    : null;
                  return (
                    <a
                      key={file.id}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 bg-background border border-border rounded-sm p-4 hover:border-accent transition-colors group"
                    >
                      <FileText className="w-5 h-5 text-accent shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-sans font-medium text-foreground truncate group-hover:text-accent transition-colors">
                          {file.file_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(file.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          {sizeLabel && ` · ${sizeLabel}`}
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-accent transition-colors shrink-0" />
                    </a>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Your Vendors */}
          {tripVendors.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="py-10"
            >
              <h2 className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4 flex items-center gap-2">
                <Users className="w-4 h-4" /> Your Vendors
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {tripVendors.map((tv) => {
                  const v = tv.vendors;
                  if (!v) return null;
                  const isLocation = v.vendor_type === "location";
                  return (
                    <div key={tv.id} className="bg-background border border-border rounded-sm p-5 hover:border-accent/30 transition-colors">
                      <div className="flex items-center gap-3 mb-3">
                        <div className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${isLocation ? 'bg-primary/10' : 'bg-accent/10'}`}>
                          {isLocation ? <MapPin className="w-4 h-4 text-primary" /> : <User className="w-4 h-4 text-accent" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{v.name}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md ${isLocation ? 'bg-primary/10 text-primary' : 'bg-accent/10 text-accent'}`}>
                              {isLocation ? "Venue" : "Service"}
                            </span>
                            {v.category && (
                              <span className="text-[10px] text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded-md">{v.category}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {v.email && (
                          <a href={`mailto:${v.email}`} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-accent transition-colors">
                            <Mail className="w-3.5 h-3.5 shrink-0" /> {v.email}
                          </a>
                        )}
                        {v.phone && (
                          <a href={`tel:${v.phone}`} className="flex items-center gap-2 text-xs text-muted-foreground hover:text-accent transition-colors">
                            <Phone className="w-3.5 h-3.5 shrink-0" /> {v.phone}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          <div id="itinerary" className="pt-10">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-2xl font-serif font-medium text-foreground">Your Itinerary</h2>
                <p className="text-sm text-muted-foreground mt-1 font-sans">Every detail, thoughtfully planned.</p>
              </div>
            </div>

            {blocks.length === 0 ? (
              <div className="text-center py-20 bg-background border border-border rounded-sm">
                <p className="text-lg font-serif text-muted-foreground mb-2">Your itinerary is being crafted</p>
                <p className="text-sm text-muted-foreground font-sans">Check back soon — we're putting the finishing touches on your perfect day.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {blocks.map((block, blockIdx) => {
                  const events = blockEvents
                    .filter((e) => e.block_id === block.id)
                    .sort((a, b) => {
                      if (a.start_time && b.start_time) return a.start_time.localeCompare(b.start_time);
                      return a.sort_order - b.sort_order;
                    });
                  const locationName = block.location_name || (block.location_vendor_id ? vendorMap[block.location_vendor_id] : null);

                  return (
                    <motion.div
                      key={block.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.08 * blockIdx }}
                      className="bg-background border border-border rounded-sm overflow-hidden shadow-sm"
                    >
                      {/* Block header */}
                      <div className="px-6 py-4 border-b border-border bg-muted/30">
                        <div className="flex items-center gap-3 flex-wrap">
                          {(block.start_time || block.end_time) && (
                            <span className="text-xs font-mono font-semibold text-accent bg-accent/10 px-2.5 py-1 rounded-md flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              {block.start_time?.slice(0, 5) || ""}
                              {block.end_time ? ` – ${block.end_time.slice(0, 5)}` : ""}
                            </span>
                          )}
                          <h3 className="text-lg font-serif font-medium text-foreground">{block.title}</h3>
                        </div>
                        {locationName && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1.5 mt-2">
                            <MapPin className="w-4 h-4 text-primary shrink-0" /> {locationName}
                          </p>
                        )}
                      </div>

                      {/* Block events list */}
                      {events.length > 0 ? (
                        <div className="divide-y divide-border">
                          {events.map((evt) => {
                            const evtVendorName = evt.vendor_id ? vendorMap[evt.vendor_id] : null;
                            return (
                              <div key={evt.id} className="px-6 py-4 flex items-start gap-4">
                                {/* Time column */}
                                <div className="shrink-0 w-14 pt-0.5">
                                  {evt.start_time ? (
                                    <span className="text-sm font-mono font-semibold text-foreground">
                                      {evt.start_time.slice(0, 5)}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-muted-foreground">—</span>
                                  )}
                                </div>

                                {/* Content */}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="text-sm font-medium text-foreground">{evt.title}</p>
                                    {evtVendorName && (
                                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-accent/10 text-accent">
                                        {evtVendorName}
                                      </span>
                                    )}
                                  </div>
                                  {evt.description && (
                                    <p className="text-xs text-muted-foreground mt-1">{evt.description}</p>
                                  )}
                                  {evt.notes && (
                                    <p className="text-xs text-muted-foreground italic mt-1">{evt.notes}</p>
                                  )}
                                  {evt.confirmation_number && (
                                    <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground bg-muted px-2 py-1 rounded-md mt-2 font-sans">
                                      <span className="font-semibold tracking-wide uppercase">Conf:</span> {evt.confirmation_number}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-6 py-4">
                          <p className="text-xs text-muted-foreground italic">No details added yet.</p>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      </main>
    </>
  );
};

export default ClientTripDetail;
