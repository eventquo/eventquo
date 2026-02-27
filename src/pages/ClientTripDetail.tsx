import { useEffect, useState, useMemo } from "react";
import { useParams, Navigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { MapPin, Clock, ExternalLink, Download, Loader2, Bell, AlertTriangle, RefreshCw, Info, Paperclip, CalendarDays, Plus, ArrowDown, Check, FileText, Receipt, Printer, CreditCard, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { motion } from "framer-motion";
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

const COMM_TYPE_LABELS: Record<string, string> = {
  email: "Email",
  call: "Call",
  text: "Text",
  other: "Note",
};

const NOTE_STYLE: Record<string, { icon: typeof AlertTriangle; color: string; textColor: string; bg: string }> = {
  important: { icon: AlertTriangle, color: "border-l-destructive", textColor: "text-destructive", bg: "bg-destructive/5" },
  update: { icon: RefreshCw, color: "border-l-accent", textColor: "text-accent", bg: "bg-accent/5" },
  general: { icon: Info, color: "border-l-muted-foreground", textColor: "text-muted-foreground", bg: "bg-muted/50" },
};

const CATEGORY_ICONS: Record<string, string> = {
  dining: "🍽️",
  activity: "🎯",
  transport: "🚗",
  accommodation: "🏨",
  other: "📌",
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
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [tripUpdates, setTripUpdates] = useState<TripUpdate[]>([]);
  const [itemNotes, setItemNotes] = useState<Record<string, ItemNote[]>>({});
  const [tripFiles, setTripFiles] = useState<TripFile[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [generating, setGenerating] = useState(false);
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);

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
      const [{ data: i }, { data: u }, { data: f }] = await Promise.all([
        supabase.from("itinerary_items").select("*").eq("trip_id", tripId).order("item_date").order("sort_order"),
        supabase.from("trip_updates").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
        supabase.from("trip_files").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }),
      ]);
      const itemsData = (i as ItineraryItem[]) || [];
      setItems(itemsData);
      setTripUpdates((u as TripUpdate[]) || []);
      setTripFiles((f as TripFile[]) || []);

      // Fetch payments for this trip
      const { data: p } = await supabase.from("payments").select("*").eq("trip_id", tripId).order("created_at", { ascending: false });
      setPayments((p as Payment[]) || []);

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
    fetchAll();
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
  if (trip.status === "draft") return <Navigate to="/my-trips" replace />;

  const formattedDates = trip.start_date
    ? `${new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })}${trip.end_date ? ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : `, ${new Date(trip.start_date + "T00:00:00").getFullYear()}`}`
    : null;

  return (
    <>
      <Helmet>
        <title>{trip.name} | The Itinerary Assistant</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <Navbar />

      {/* Hero Section */}
      <section className="relative h-[70vh] min-h-[500px] flex items-end overflow-hidden">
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
              <AddOnsDialog
                tripId={tripId!}
                trigger={
                  <button className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 backdrop-blur-sm border border-white/30 text-white font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-white/20 transition-colors">
                    <Plus className="w-4 h-4" /> Add-ons
                  </button>
                }
              />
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

          {/* Invoices */}
          {payments.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="py-10"
            >
              <h2 className="text-xs font-sans font-semibold tracking-[0.25em] uppercase text-accent mb-4 flex items-center gap-2">
                <Receipt className="w-4 h-4" /> Invoices
              </h2>
              <div className="space-y-2">
                {payments.map((payment) => {
                  const statusColors: Record<string, string> = {
                    paid: "bg-green-100 text-green-800",
                    pending: "bg-amber-100 text-amber-800",
                    refunded: "bg-muted text-muted-foreground",
                    failed: "bg-destructive/10 text-destructive",
                  };
                  const statusClass = statusColors[payment.status] || statusColors.pending;
                  const formattedAmount = new Intl.NumberFormat("en-CA", { style: "currency", currency: payment.currency.toUpperCase() }).format(payment.amount);

                  const printInvoice = () => {
                    const printWindow = window.open("", "_blank");
                    if (!printWindow) return;
                    printWindow.document.write(`
                      <!DOCTYPE html>
                      <html><head><title>Invoice</title>
                      <style>
                        body { font-family: Georgia, serif; max-width: 600px; margin: 40px auto; padding: 20px; color: #1a2238; }
                        .header { text-align: center; border-bottom: 2px solid #c9a96e; padding-bottom: 20px; margin-bottom: 30px; }
                        .header h1 { font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: #c9a96e; margin: 0; }
                        .header p { font-size: 24px; margin: 10px 0 0; }
                        .detail { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #eee; font-size: 14px; }
                        .label { color: #888; text-transform: uppercase; font-size: 10px; letter-spacing: 2px; font-family: sans-serif; }
                        .amount { font-size: 28px; text-align: center; margin: 30px 0; }
                        .footer { text-align: center; margin-top: 40px; font-size: 11px; color: #888; }
                        @media print { body { margin: 0; } }
                      </style></head><body>
                        <div class="header">
                          <h1>The Itinerary Assistant</h1>
                          <p>Invoice</p>
                        </div>
                        <div class="detail"><span class="label">Date</span><span>${new Date(payment.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</span></div>
                        ${payment.package_type ? `<div class="detail"><span class="label">Description</span><span>${payment.package_type}</span></div>` : ""}
                        <div class="detail"><span class="label">Status</span><span>${payment.status.charAt(0).toUpperCase() + payment.status.slice(1)}</span></div>
                        <div class="amount"><strong>${formattedAmount}</strong></div>
                        ${trip ? `<div class="detail"><span class="label">Trip</span><span>${trip.name}</span></div>` : ""}
                        <div class="footer">
                          <p>Thoughtfully planned. Locally curated. Stress-free.</p>
                          <p>© ${new Date().getFullYear()} The Itinerary Assistant · Okanagan, BC</p>
                        </div>
                      </body></html>
                    `);
                    printWindow.document.close();
                    setTimeout(() => printWindow.print(), 300);
                  };

                  return (
                    <div
                      key={payment.id}
                      className="bg-background border border-border rounded-sm p-4 group"
                    >
                      <div className="flex items-center gap-3">
                        <Receipt className="w-5 h-5 text-accent shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-sans font-medium text-foreground">
                              {formattedAmount}
                            </p>
                            <span className={`text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full ${statusClass}`}>
                              {payment.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {payment.package_type && `${payment.package_type} · `}
                            {new Date(payment.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                            {payment.due_date && ` · Due ${new Date(payment.due_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={printInvoice}
                          className="text-muted-foreground hover:text-accent gap-1.5"
                        >
                          <Printer className="w-4 h-4" /> Print
                        </Button>
                      </div>

                      {/* Payment options for pending invoices */}
                      {payment.status === "pending" && (
                        <div className="mt-3 pt-3 border-t border-border">
                          <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2">Pay This Invoice</p>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <Button
                              size="sm"
                              className="gap-2 flex-1"
                              disabled={payingInvoiceId === payment.id}
                              onClick={async () => {
                                setPayingInvoiceId(payment.id);
                                try {
                                  const { data, error } = await supabase.functions.invoke("pay-invoice", {
                                    body: { payment_id: payment.id },
                                  });
                                  if (error) throw error;
                                  if (data?.url) window.location.href = data.url;
                                } catch (e: any) {
                                  console.error("Pay invoice error:", e);
                                  toast.error("Failed to start payment. Please try again.");
                                }
                                setPayingInvoiceId(null);
                              }}
                            >
                              {payingInvoiceId === payment.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                              Pay with Card
                            </Button>
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button variant="outline" size="sm" className="gap-2 flex-1">
                                  <Mail className="w-4 h-4" /> Pay by e-Transfer
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="sm:max-w-md">
                                <DialogHeader>
                                  <DialogTitle className="font-serif">Pay by Interac e-Transfer</DialogTitle>
                                </DialogHeader>
                                <div className="space-y-4 py-2">
                                  <p className="text-sm text-muted-foreground">
                                    Send an Interac e-Transfer for <strong className="text-foreground">{formattedAmount}</strong> to:
                                  </p>
                                  <div className="bg-muted rounded-sm p-4 text-center">
                                    <p className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-1">Email</p>
                                    <p className="text-lg font-sans font-medium text-foreground select-all">itineraryassistant@gmail.com</p>
                                  </div>
                                  <div className="text-xs text-muted-foreground space-y-1.5">
                                    <p>📌 Please include your <strong>name</strong> and <strong>invoice reference</strong> in the e-Transfer message:</p>
                                    <div className="bg-muted rounded-sm px-3 py-2 font-mono text-foreground select-all">
                                      INV-{payment.id.slice(0, 8).toUpperCase()}
                                    </div>
                                    <p>Your invoice will be marked as paid once we confirm receipt of your e-Transfer.</p>
                                  </div>
                                </div>
                              </DialogContent>
                            </Dialog>
                          </div>
                        </div>
                      )}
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

            {items.length === 0 ? (
              <div className="text-center py-20 bg-background border border-border rounded-sm">
                <p className="text-lg font-serif text-muted-foreground mb-2">Your itinerary is being crafted</p>
                <p className="text-sm text-muted-foreground font-sans">Check back soon — we're putting the finishing touches on your perfect trip.</p>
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

                    {/* Items for this date */}
                    <div className="space-y-4 ml-2 pl-8 border-l-2 border-border">
                      {dateItems.map((item, itemIdx) => {
                        const mapsUrl = getMapsUrl(item);
                        const notes = itemNotes[item.id] || [];
                        const emoji = CATEGORY_ICONS[item.category] || "📌";

                        return (
                          <motion.div
                            key={item.id}
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.05 * itemIdx + 0.1 * dateIdx }}
                            className="relative bg-background border border-border rounded-sm shadow-sm overflow-hidden hover:shadow-md transition-shadow"
                          >
                            {/* Timeline dot */}
                            <div className="absolute -left-[calc(2rem+5px)] top-6 w-2.5 h-2.5 rounded-full bg-accent border-2 border-background" />

                            <div className="p-5">
                              {/* Category & time */}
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

          {/* Bottom CTA */}
          <div className="mt-16 text-center">
            <div className="bg-primary rounded-sm p-10">
              <h3 className="text-2xl font-serif font-medium text-primary-foreground mb-2">Want to enhance your trip?</h3>
              <p className="text-sm text-primary-foreground/70 font-sans mb-6">Add accommodation sourcing, transportation, or upgrade your package.</p>
              <AddOnsDialog
                tripId={tripId!}
                trigger={
                  <button className="inline-flex items-center gap-2 px-8 py-3 bg-[hsl(var(--gold))] text-[hsl(var(--navy-dark))] font-sans font-semibold text-xs tracking-widest uppercase rounded-sm hover:bg-[hsl(var(--gold-light))] transition-colors">
                    <Plus className="w-4 h-4" /> Add-ons
                  </button>
                }
              />
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
};

export default ClientTripDetail;
