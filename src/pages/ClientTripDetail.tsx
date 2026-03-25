import { useEffect, useState, useMemo } from "react";
import { useParams, Navigate, useSearchParams, Link } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { MapPin, Clock, ExternalLink, Download, Loader2, Bell, CalendarDays, ArrowDown, Check, CheckCircle2, FileText, Mail, Users, Phone, User, X, ClipboardList, ArrowLeft, Eye, Star } from "lucide-react";
import ClientDesignReview from "@/components/client/ClientDesignReview";
import GuestListSection from "@/components/admin/GuestListSection";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { motion, AnimatePresence } from "framer-motion";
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

interface DbAddon {
  id: string;
  label: string;
  price: number;
  has_quantity: boolean;
  unit_label: string | null;
}

interface EventForm {
  id: string;
  name: string;
  description: string | null;
  brand_color: string;
  submitted?: boolean;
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
    if (diff <= 0) return { days: 0, hours: 0, label: "Your event is here!" };
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    return { days, hours, label: days === 0 ? "Today!" : `${days} day${days !== 1 ? "s" : ""} to go` };
  }, [targetDate, now]);
};

const AddOnsDialog = ({ trigger, tripId }: { trigger: React.ReactNode; tripId: string }) => {
  const [addons, setAddons] = useState<DbAddon[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    const fetchAddons = async () => {
      setFetching(true);
      const { data } = await supabase
        .from("invoice_line_items")
        .select("id, label, price, has_quantity, unit_label")
        .eq("item_type", "addon")
        .eq("is_active", true)
        .order("sort_order");
      setAddons((data as DbAddon[]) || []);
      setFetching(false);
    };
    fetchAddons();
  }, []);

  const toggle = (id: string) => {
    setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
    if (!quantities[id]) setQuantities((q) => ({ ...q, [id]: 1 }));
  };
  const setQty = (id: string, val: number) => setQuantities((q) => ({ ...q, [id]: Math.max(1, val) }));
  const total = addons.filter((a) => selected.includes(a.id)).reduce((s, a) => s + a.price * (quantities[a.id] || 1), 0);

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
          <DialogTitle className="font-serif text-xl">Add Services to Your Event</DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">Enhance your experience with these optional add-ons.</p>
        </DialogHeader>
        {fetching ? (
          <div className="py-8 flex items-center justify-center text-muted-foreground text-sm">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading add-ons…
          </div>
        ) : addons.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">No add-ons available at this time.</p>
        ) : (
          <div className="space-y-3 mt-2">
            {addons.map((addon) => {
              const isSelected = selected.includes(addon.id);
              const hasUnit = addon.has_quantity && !!addon.unit_label;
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
                        <span className="text-sm font-semibold text-accent">${Number(addon.price).toFixed(2)}{hasUnit ? ` ${addon.unit_label}` : ""}</span>
                        {isSelected && <Check className="w-4 h-4 text-accent" />}
                      </div>
                    </div>
                  </button>
                  {isSelected && hasUnit && (
                    <div className="flex items-center gap-3 mt-2 ml-4">
                      <label className="text-xs font-sans text-muted-foreground">Quantity:</label>
                      <button onClick={() => setQty(addon.id, qty - 1)} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                      <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                      <button onClick={() => setQty(addon.id, qty + 1)} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                      <span className="text-xs text-muted-foreground ml-auto">${(addon.price * qty).toFixed(2)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {selected.length > 0 && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-sans font-semibold text-foreground">Total</span>
              <span className="text-lg font-semibold text-accent">${total.toFixed(2)}</span>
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

const ClientTripDetail = ({ previewMode = false }: { previewMode?: boolean }) => {
  const { tripId } = useParams();
  const [searchParams] = useSearchParams();
  const { user, loading, role } = useAuth();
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
  const [vendorRatings, setVendorRatings] = useState<Record<string, number>>({});
  const [ratingHover, setRatingHover] = useState<Record<string, number>>({});
  const [openUpdateId, setOpenUpdateId] = useState<string | null>(null);
  const [eventForms, setEventForms] = useState<EventForm[]>([]);
  const countdown = useCountdown(trip?.start_date ?? null);
  const [clientTab, setClientTab] = useState<"itinerary" | "approvals" | "guests">("itinerary");

  // Auto-dismiss update notifications for this trip when viewed
  useEffect(() => {
    if (!tripId) return;
    try {
      const stored = localStorage.getItem("eq_dismissed_notifs");
      const dismissed: string[] = stored ? JSON.parse(stored) : [];
      const key = `update-`;
      // We need to dismiss all update notifications for this trip
      // Fetch trip_updates for this trip and dismiss them
      supabase
        .from("trip_updates")
        .select("id")
        .eq("trip_id", tripId)
        .then(({ data }) => {
          if (!data?.length) return;
          const newIds = data.map((u) => `update-${u.id}`);
          const existing = new Set(dismissed);
          let changed = false;
          newIds.forEach((id) => {
            if (!existing.has(id)) { existing.add(id); changed = true; }
          });
          if (changed) {
            localStorage.setItem("eq_dismissed_notifs", JSON.stringify([...existing]));
            // Dispatch storage event so ClientLayout picks it up
            window.dispatchEvent(new Event("storage"));
          }
        });
    } catch {}
  }, [tripId]);

  useEffect(() => {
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

      const [{ data: p }, { data: tv }, { data: ib }, { data: be }, { data: ef }] = await Promise.all([
        supabase.from("payments").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }),
        supabase.from("trip_vendors").select("id, vendor_id, vendors(name, email, phone, category, vendor_type)").eq("trip_id", tripId),
        supabase.from("itinerary_blocks").select("*").eq("trip_id", tripId).order("sort_order"),
        supabase.from("block_events").select("*, itinerary_blocks!inner(trip_id)").eq("itinerary_blocks.trip_id", tripId).order("sort_order"),
        (supabase.from("trip_forms" as any) as any).select("form_id, forms:form_id(id, name, description, brand_color)").eq("trip_id", tripId),
      ]);
      setPayments((p as Payment[]) || []);
      const tvData = (tv as unknown as TripVendorWithDetails[]) || [];
      setTripVendors(tvData);
      setBlocks((ib as unknown as ItineraryBlock[]) || []);
      setBlockEvents(((be as unknown as any[]) || []).map(({ itinerary_blocks: _, ...rest }) => rest as BlockEvent));

      // Map forms and check submission status
      const rawForms = ((ef as any[]) || []).map((r: any) => r.forms).filter(Boolean) as EventForm[];
      if (rawForms.length > 0) {
        const { data: clientId } = await supabase.rpc("get_client_id_for_user");
        if (clientId) {
          const formIds = rawForms.map((f) => f.id);
          const { data: subs } = await supabase
            .from("form_submissions")
            .select("form_id")
            .eq("client_id", clientId)
            .in("form_id", formIds);
          const submittedIds = new Set((subs || []).map((s: any) => s.form_id));
          rawForms.forEach((f) => { f.submitted = submittedIds.has(f.id); });
        }
      }
      setEventForms(rawForms);

      const vMap: Record<string, string> = {};
      tvData.forEach((item) => { if (item.vendors) vMap[item.vendor_id] = item.vendors.name; });
      setVendorMap(vMap);

      // Fetch existing ratings by this user
      if (tvData.length > 0) {
        const tvIds = tvData.map((t) => t.id);
        const { data: ratings } = await (supabase
          .from("vendor_ratings" as any)
          .select("trip_vendor_id, rating")
          .in("trip_vendor_id", tvIds) as any);
        const rMap: Record<string, number> = {};
        ((ratings as any[]) || []).forEach((r: any) => { rMap[r.trip_vendor_id] = r.rating; });
        setVendorRatings(rMap);
      }
    };
    fetchAll();
  }, [tripId]);

  if (loading) return null;
  if (!user) return <Navigate to="/auth" replace />;

  const downloadPdf = async () => {
    setGenerating(true);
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
  if (trip.status === "draft" && !previewMode) return <Navigate to="/portal" replace />;

  const formattedDates = trip.start_date
    ? `${new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })}${trip.end_date ? ` — ${new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : `, ${new Date(trip.start_date + "T00:00:00").getFullYear()}`}`
    : null;

  const selectedUpdate = tripUpdates.find((u) => u.id === openUpdateId);

  return (
    <>
      <Helmet>
        <title>{trip.name} | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      {/* Admin Preview Banner */}
      {previewMode && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-accent text-accent-foreground py-2.5 px-4 flex items-center justify-center gap-3 shadow-lg">
          <Eye className="w-4 h-4" />
          <span className="text-sm font-sans font-semibold">Client Preview Mode</span>
          <Link
            to={`/admin/events/${tripId}`}
            className="ml-4 text-xs font-sans font-medium underline underline-offset-2 hover:no-underline flex items-center gap-1"
          >
            <ArrowLeft className="w-3 h-3" /> Back to Admin
          </Link>
        </div>
      )}

      {/* Hero — more compact */}
      <section className="relative h-[50vh] min-h-[360px] flex items-end overflow-hidden -m-3 sm:-m-6 lg:-m-8 mb-0">
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${trip.cover_photo_url || tripHeroBg})` }} />
        <div className="absolute inset-0 bg-navy-dark/55" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-dark via-navy-dark/40 to-transparent" />

        <div className="relative z-10 container mx-auto px-6 pb-8 max-w-5xl">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <p className="text-[10px] font-sans font-semibold tracking-[0.3em] uppercase text-[hsl(var(--gold-light))] mb-2">Your Experience</p>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-serif font-medium text-white mb-2 leading-tight">{trip.name}</h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/70 font-sans">
              {trip.destination && (
                <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4 text-[hsl(var(--gold))]" /> {trip.destination}</span>
              )}
              {formattedDates && (
                <span className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4" /> {formattedDates}</span>
              )}
              {trip.status === "editing" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 border border-amber-400/30 text-amber-200 text-[10px] font-semibold tracking-widest uppercase rounded-full">Being Updated</span>
              )}
              {trip.status === "complete" && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-500/20 border border-green-400/30 text-green-200 text-[10px] font-semibold tracking-widest uppercase rounded-full"><Check className="w-3 h-3" /> Complete</span>
              )}
            </div>

            {/* Compact countdown + actions row */}
            <div className="flex flex-wrap items-center gap-4 mt-5">
              {countdown && countdown.days > 0 && (
                <div className="inline-flex items-center gap-4 bg-white/10 backdrop-blur-md border border-white/20 rounded-lg px-5 py-2.5">
                  <div className="text-center">
                    <span className="text-2xl font-serif font-medium text-white">{countdown.days}</span>
                    <p className="text-[9px] font-sans tracking-widest uppercase text-white/50">Days</p>
                  </div>
                  <div className="w-px h-8 bg-white/20" />
                  <div className="text-center">
                    <span className="text-2xl font-serif font-medium text-white">{countdown.hours}</span>
                    <p className="text-[9px] font-sans tracking-widest uppercase text-white/50">Hours</p>
                  </div>
                </div>
              )}
              {countdown && countdown.days === 0 && (
                <p className="text-base font-serif text-[hsl(var(--gold))] italic">✨ {countdown.label}</p>
              )}
              <Button onClick={downloadPdf} disabled={generating} variant="ghost" size="sm" className="text-white/60 hover:text-white hover:bg-white/10 gap-1.5 text-xs">
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                PDF
              </Button>

              {/* Updates bell */}
              {tripUpdates.length > 0 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button className="relative p-2 rounded-lg bg-white/10 backdrop-blur-md border border-white/20 hover:bg-white/20 transition-colors">
                      <Bell className="w-4 h-4 text-white" />
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive rounded-full flex items-center justify-center text-[9px] font-bold text-white">
                        {tripUpdates.length}
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-80 p-0 rounded-lg overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-border bg-muted/50">
                      <h3 className="text-xs font-sans font-semibold text-foreground">Updates</h3>
                    </div>
                    <div className="divide-y divide-border/50 max-h-72 overflow-y-auto">
                      {tripUpdates.map((u) => (
                        <button
                          key={u.id}
                          onClick={() => setOpenUpdateId(u.id)}
                          className="w-full text-left px-4 py-3 hover:bg-muted/30 transition-colors"
                        >
                          <p className="text-[13px] font-sans font-medium text-foreground leading-snug">{u.title}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                          </p>
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Update detail dialog */}
      <Dialog open={!!openUpdateId} onOpenChange={(open) => { if (!open) setOpenUpdateId(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-lg">{selectedUpdate?.title}</DialogTitle>
            {selectedUpdate && (
              <p className="text-xs text-muted-foreground">
                {new Date(selectedUpdate.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
              </p>
            )}
          </DialogHeader>
          {selectedUpdate?.content ? (
            <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{selectedUpdate.content}</p>
          ) : (
            <p className="text-sm text-muted-foreground italic">No additional details.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Content */}
      <main className="pb-16 bg-[hsl(var(--cream))]">
        <div className="container mx-auto px-4 sm:px-6 max-w-5xl">
          {/* Tab Bar */}
          <div className="flex gap-1 mb-6 bg-background/80 p-1 rounded-xl w-fit">
            <button
              onClick={() => setClientTab("itinerary")}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                clientTab === "itinerary" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Your Itinerary
            </button>
            <button
              onClick={() => setClientTab("approvals")}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                clientTab === "approvals" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Approvals
            </button>
            <button
              onClick={() => setClientTab("guests")}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                clientTab === "guests" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-1.5"><Users className="w-4 h-4" /> Guest List</span>
            </button>
          </div>

          {clientTab === "guests" ? (
            <GuestListSection tripId={trip.id} />
          ) : clientTab === "approvals" ? (
            <ClientDesignReview tripId={trip.id} />
          ) : (
          <div className="grid lg:grid-cols-[1fr_300px] gap-6">

            {/* ── Main: Your Itinerary ── */}
            <div id="itinerary">
              <h2 className="text-lg font-serif font-semibold text-foreground mb-4">Your Itinerary</h2>

              {blocks.length === 0 ? (
                <div className="text-center py-14 bg-background border border-border rounded-lg">
                  <CalendarDays className="w-7 h-7 text-muted-foreground/30 mx-auto mb-2" />
                  <p className="text-sm font-serif text-muted-foreground">Your itinerary is being crafted</p>
                  <p className="text-xs text-muted-foreground/60 font-sans mt-0.5">Check back soon for the details.</p>
                </div>
              ) : (
                <div className="space-y-3">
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
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.05 * blockIdx }}
                        className="bg-background rounded-lg border border-border overflow-hidden"
                      >
                        {/* Block header */}
                        <div className="px-4 py-3 bg-primary/[0.03] border-b border-border flex items-center gap-2.5 flex-wrap">
                          {(block.start_time || block.end_time) && (
                            <span className="text-[11px] font-mono font-semibold text-accent bg-accent/10 px-2 py-0.5 rounded flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {block.start_time?.slice(0, 5) || ""}
                              {block.end_time ? ` – ${block.end_time.slice(0, 5)}` : ""}
                            </span>
                          )}
                          <h3 className="text-[15px] font-serif font-semibold text-foreground leading-tight">{block.title}</h3>
                          {locationName && (
                            <span className="ml-auto text-xs text-muted-foreground flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-primary" /> {locationName}
                            </span>
                          )}
                        </div>

                        {/* Events */}
                        {events.length > 0 ? (
                          <ul className="divide-y divide-border/50">
                            {events.map((evt) => {
                              const evtVendorName = evt.vendor_id ? vendorMap[evt.vendor_id] : null;
                              return (
                                <li key={evt.id} className="px-4 py-2.5 flex items-start gap-3 hover:bg-muted/20 transition-colors">
                                  <div className="shrink-0 w-11 pt-0.5 text-right">
                                    {evt.start_time ? (
                                      <span className="text-xs font-mono font-semibold text-foreground/60">{evt.start_time.slice(0, 5)}</span>
                                    ) : (
                                      <span className="text-[10px] text-muted-foreground/40">—</span>
                                    )}
                                  </div>
                                  <div className="w-px self-stretch bg-border/50 shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="text-sm font-sans font-medium text-foreground">{evt.title}</p>
                                      {evtVendorName && (
                                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-accent/10 text-accent">{evtVendorName}</span>
                                      )}
                                    </div>
                                    {evt.description && <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{evt.description}</p>}
                                    {evt.notes && <p className="text-xs text-muted-foreground/70 italic mt-0.5">{evt.notes}</p>}
                                    {evt.confirmation_number && (
                                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded mt-1 font-mono">
                                        Conf: {evt.confirmation_number}
                                      </span>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <div className="px-4 py-3">
                            <p className="text-xs text-muted-foreground/50 italic">Details coming soon.</p>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>


            {/* ── Sidebar ── */}
            <aside className="space-y-4">
              <h2 className="text-lg font-serif font-semibold text-foreground">At a Glance</h2>

              {/* Vendors */}
              {tripVendors.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-background rounded-lg border border-border overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-border bg-primary/[0.03]">
                    <h3 className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-1.5">
                      <Users className="w-3 h-3 text-accent" /> Your Vendors
                    </h3>
                  </div>
                  <div className="divide-y divide-border/50">
                    {tripVendors.map((tv) => {
                      const v = tv.vendors;
                      if (!v) return null;
                      const isLocation = v.vendor_type === "location";
                      return (
                        <div key={tv.id} className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className={`shrink-0 w-6 h-6 rounded flex items-center justify-center ${isLocation ? 'bg-primary/10' : 'bg-accent/10'}`}>
                              {isLocation ? <MapPin className="w-3 h-3 text-primary" /> : <User className="w-3 h-3 text-accent" />}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-sans font-medium text-foreground leading-tight">{v.name}</p>
                              <span className={`text-[10px] ${isLocation ? 'text-primary/60' : 'text-accent/60'}`}>
                                {isLocation ? "Venue" : "Service"}{v.category ? ` · ${v.category}` : ""}
                              </span>
                            </div>
                          </div>
                          <div className="mt-1.5 space-y-0.5 pl-8">
                            {v.email && (
                              <a href={`mailto:${v.email}`} className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-accent transition-colors">
                                <Mail className="w-2.5 h-2.5 shrink-0" /> {v.email}
                              </a>
                            )}
                            {v.phone && (
                              <a href={`tel:${v.phone}`} className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-accent transition-colors">
                                <Phone className="w-2.5 h-2.5 shrink-0" /> {v.phone}
                              </a>
                            )}
                          </div>
                          {/* Star Rating */}
                          {(trip?.status === "complete" || (trip?.start_date && new Date(trip.start_date + "T00:00:00") < new Date())) && (
                            <div className="mt-2 pl-8">
                              <p className="text-[10px] text-muted-foreground mb-1">Rate this vendor</p>
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((star) => {
                                  const current = vendorRatings[tv.id] || 0;
                                  const hover = ratingHover[tv.id] || 0;
                                  const filled = star <= (hover || current);
                                  return (
                                    <button
                                      key={star}
                                      className="hover:scale-110 transition-transform"
                                      onMouseEnter={() => setRatingHover((p) => ({ ...p, [tv.id]: star }))}
                                      onMouseLeave={() => setRatingHover((p) => ({ ...p, [tv.id]: 0 }))}
                                      onClick={async () => {
                                        if (!user) return;
                                        const { error } = await (supabase.from("vendor_ratings" as any) as any).upsert({
                                          trip_vendor_id: tv.id,
                                          trip_id: tripId,
                                          vendor_id: tv.vendor_id,
                                          user_id: user.id,
                                          rating: star,
                                        }, { onConflict: "trip_vendor_id,user_id" });
                                        if (!error) {
                                          setVendorRatings((p) => ({ ...p, [tv.id]: star }));
                                        }
                                      }}
                                    >
                                      <Star className={`w-4 h-4 ${filled ? "text-yellow-500 fill-yellow-500" : "text-muted-foreground/30"}`} />
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* Documents */}
              {tripFiles.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="bg-background rounded-lg border border-border overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-border bg-primary/[0.03]">
                    <h3 className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-1.5">
                      <FileText className="w-3 h-3 text-accent" /> Documents
                    </h3>
                  </div>
                  <div className="divide-y divide-border/50">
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
                          className="flex items-center gap-2 px-4 py-2.5 hover:bg-muted/20 transition-colors group"
                        >
                          <FileText className="w-3.5 h-3.5 text-accent shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-sans font-medium text-foreground truncate group-hover:text-accent transition-colors">{file.file_name}</p>
                            <p className="text-[10px] text-muted-foreground/50">
                              {new Date(file.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                              {sizeLabel && ` · ${sizeLabel}`}
                            </p>
                          </div>
                          <ExternalLink className="w-3 h-3 text-muted-foreground/30 group-hover:text-accent transition-colors shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              {/* Forms */}
              {eventForms.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="bg-background rounded-lg border border-border overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-border bg-primary/[0.03]">
                    <h3 className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-1.5">
                      <ClipboardList className="w-3 h-3 text-accent" /> Forms
                    </h3>
                  </div>
                  <div className="divide-y divide-border/50">
                    {eventForms.map((ef) => {
                      const formUrl = `${window.location.origin}/forms/${ef.id}`;
                      return (
                        <a
                          key={ef.id}
                          href={formUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 px-4 py-2.5 hover:bg-muted/20 transition-colors group"
                        >
                          {ef.submitted ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                          ) : (
                            <ClipboardList className="w-3.5 h-3.5 text-accent shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-sans font-medium text-foreground truncate group-hover:text-accent transition-colors">{ef.name}</p>
                            <p className="text-[10px] text-muted-foreground/50 truncate">
                              {ef.submitted ? "Submitted" : "Pending"}
                            </p>
                          </div>
                          <ExternalLink className="w-3 h-3 text-muted-foreground/30 group-hover:text-accent transition-colors shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </motion.div>
              )}

              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-primary rounded-lg p-4 text-center">
                <p className="text-[10px] font-sans font-semibold tracking-widest uppercase text-primary-foreground/70 mb-0.5">Enhance Your Experience</p>
                <p className="text-[11px] text-primary-foreground/40 mb-3 font-sans">Add accommodation, transport & more.</p>
                <AddOnsDialog
                  trigger={
                    <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90 text-[11px] font-sans font-semibold tracking-wider uppercase w-full">
                      View Add-Ons
                    </Button>
                  }
                  tripId={trip.id}
                />
              </motion.div>
            </aside>
          </div>
          )}
        </div>
      </main>
    </>
  );
};

export default ClientTripDetail;
