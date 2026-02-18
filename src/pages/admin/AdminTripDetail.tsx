import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowLeft, Plus, MapPin, Clock, Trash2, ExternalLink, Pencil, MessageSquare, ChevronDown, ChevronUp, Loader2, Send, Bell, AlertTriangle, Info, RefreshCw, Paperclip, FileText, X, CreditCard, Percent, CheckCircle2, DollarSign, Download, Calendar, User, Mail, Phone, ShoppingBag, Check, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  package_type: string | null;
  notes: string | null;
  client_id: string;
  budget: number | null;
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
  cost: number | null;
  notes: string | null;
  sort_order: number;
  vendor_id: string | null;
  markup_applied: boolean;
  markup_amount: number | null;
  markup_charged_at: string | null;
  markup_stripe_charge_id: string | null;
}

interface ClientInfo {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
}

interface Vendor {
  id: string;
  name: string;
  category: string | null;
}

interface ItemComm {
  id: string;
  comm_date: string;
  comm_type: string;
  subject: string | null;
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

const NOTE_TYPES = [
  { value: "important", label: "Important", icon: AlertTriangle, color: "border-l-destructive" },
  { value: "update", label: "Update", icon: RefreshCw, color: "border-l-accent" },
  { value: "general", label: "General", icon: Info, color: "border-l-muted-foreground" },
] as const;

const CATEGORIES = ["dining", "activity", "transport", "accommodation", "other"];
const STATUSES = ["draft", "published", "editing", "complete"];

const AdminTripDetail = () => {
  const { tripId } = useParams();
  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [clientInfo, setClientInfo] = useState<ClientInfo | null>(null);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);
  const [showEditTrip, setShowEditTrip] = useState(false);
  const [tripForm, setTripForm] = useState({ name: "", destination: "", start_date: "", end_date: "", package_type: "", notes: "", budget: "", client_id: "" });
  const [allClients, setAllClients] = useState<{ id: string; first_name: string; last_name: string }[]>([]);

  // Item communications
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [itemComms, setItemComms] = useState<ItemComm[]>([]);
  const [showAddComm, setShowAddComm] = useState(false);
  const [commForm, setCommForm] = useState({ comm_type: "email", subject: "", notes: "" });

  // Vendor creation inline
  const [showNewVendor, setShowNewVendor] = useState(false);
  const [newVendorName, setNewVendorName] = useState("");

  // Trip updates
  const [tripUpdates, setTripUpdates] = useState<TripUpdate[]>([]);
  const [showAddUpdate, setShowAddUpdate] = useState(false);
  const [updateForm, setUpdateForm] = useState({ title: "", content: "" });

  // Item comment counts
  const [itemCommCounts, setItemCommCounts] = useState<Record<string, number>>({});

  // Item notes
  const [itemNotes, setItemNotes] = useState<Record<string, ItemNote[]>>({});
  const [showAddNoteForItem, setShowAddNoteForItem] = useState<string | null>(null);
  const [noteForm, setNoteForm] = useState({ note_type: "general", content: "" });
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [uploadingNote, setUploadingNote] = useState(false);

  // Card on file & markup
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);
  const [chargingMarkup, setChargingMarkup] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [showAddonDialog, setShowAddonDialog] = useState(false);
  const [selectedAddons, setSelectedAddons] = useState<Record<string, number>>({});
  const [chargingAddon, setChargingAddon] = useState(false);

  // Manual card on file (for vendor bookings)
  const [showManualCard, setShowManualCard] = useState(false);
  const [showManualCardNumbers, setShowManualCardNumbers] = useState(false);
  const [manualCardForm, setManualCardForm] = useState({ card_holder_name: "", card_number: "", card_expiry: "", card_cvv: "" });
  const [savingManualCard, setSavingManualCard] = useState(false);

  // Payments on this trip
  interface PaymentRow {
    id: string;
    amount: number;
    currency: string;
    status: string;
    package_type: string | null;
    stripe_session_id: string | null;
    created_at: string;
  }
  const [tripPayments, setTripPayments] = useState<PaymentRow[]>([]);
  const [showInvoiceDialog, setShowInvoiceDialog] = useState(false);
  const [invoicePackage, setInvoicePackage] = useState("");
  const [invoiceAddons, setInvoiceAddons] = useState<Record<string, number>>({});
  const [invoiceCustomDesc, setInvoiceCustomDesc] = useState("");
  const [invoiceCustomAmount, setInvoiceCustomAmount] = useState("");
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<"etransfer" | "credit_card">("etransfer");
  const [creatingInvoice, setCreatingInvoice] = useState(false);
  const [markingPaid, setMarkingPaid] = useState<string | null>(null);

  const INVOICE_PACKAGES = [
    { id: "package-1", label: "Package 1: Custom Itinerary", price: 350 },
    { id: "package-2", label: "Package 2: Done-For-You", price: 500 },
    { id: "package-3", label: "Package 3: Big Bang Concierge", price: 750 },
  ];
  const INVOICE_ADDONS = [
    { id: "accommodation", label: "Accommodation Sourcing", price: 300, hasQty: false },
    { id: "transportation", label: "Transportation Sourcing", price: 300, hasQty: false },
    { id: "extra_days", label: "Extra Days", price: 95, hasQty: true, unit: "/day" },
    { id: "extra_people", label: "Extra People", price: 15, hasQty: true, unit: "/guest" },
  ];

  const invoiceTotal = (() => {
    let total = 0;
    const pkg = INVOICE_PACKAGES.find(p => p.id === invoicePackage);
    if (pkg) total += pkg.price;
    for (const addon of INVOICE_ADDONS) {
      if (addon.id in invoiceAddons) total += addon.price * (invoiceAddons[addon.id] || 1);
    }
    if (invoiceCustomAmount) total += parseFloat(invoiceCustomAmount) || 0;
    return total;
  })();

  const invoiceDescription = (() => {
    const parts: string[] = [];
    const pkg = INVOICE_PACKAGES.find(p => p.id === invoicePackage);
    if (pkg) parts.push(pkg.label);
    for (const addon of INVOICE_ADDONS) {
      if (addon.id in invoiceAddons) {
        const qty = invoiceAddons[addon.id] || 1;
        parts.push(`${addon.label}${qty > 1 ? ` x${qty}` : ""}`);
      }
    }
    if (invoiceCustomDesc.trim()) parts.push(invoiceCustomDesc.trim());
    return parts.join(" + ");
  })();

  const resetInvoiceForm = () => {
    setInvoicePackage("");
    setInvoiceAddons({});
    setInvoiceCustomDesc("");
    setInvoiceCustomAmount("");
    setInvoicePaymentMethod("etransfer");
  };

  // Trip files
  interface TripFile {
    id: string;
    file_name: string;
    file_path: string;
    file_size: number | null;
    created_at: string;
  }
  const [tripFiles, setTripFiles] = useState<TripFile[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  const emptyForm = {
    title: "", item_date: "", start_time: "", end_time: "",
    description: "", location_name: "", location_address: "",
    location_lat: "", location_lng: "", category: "activity",
    confirmation_number: "", cost: "", notes: "", vendor_id: "",
  };
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const fetchData = async () => {
    if (!tripId) return;
    const [{ data: t }, { data: i }, { data: v }, { data: u }, { data: tf }] = await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).maybeSingle(),
      supabase.from("itinerary_items").select("*").eq("trip_id", tripId).order("item_date").order("sort_order"),
      supabase.from("vendors").select("id, name, category").order("name"),
      supabase.from("trip_updates").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
      supabase.from("trip_files" as any).select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
    ]);
    setTrip(t as Trip | null);
    setItems((i as ItineraryItem[]) || []);
    setVendors((v as Vendor[]) || []);

    // Fetch payments for this trip
    if (tripId) {
      const { data: pData } = await supabase
        .from("payments")
        .select("id, amount, currency, status, package_type, stripe_session_id, created_at")
        .eq("trip_id", tripId)
        .order("created_at", { ascending: false });
      setTripPayments((pData as PaymentRow[]) || []);
    }

    // Fetch client info
    if (t?.client_id) {
      const { data: c } = await supabase.from("clients").select("id, first_name, last_name, email, phone").eq("id", t.client_id).maybeSingle();
      setClientInfo(c as ClientInfo | null);
    }
    setTripUpdates((u as TripUpdate[]) || []);
    setTripFiles((tf as TripFile[]) || []);

    // Fetch comment counts per item
    if (i && i.length > 0) {
      const itemIds = (i as ItineraryItem[]).map(item => item.id);
      const { data: comms } = await supabase
        .from("itinerary_item_communications")
        .select("item_id")
        .in("item_id", itemIds);
      const counts: Record<string, number> = {};
      (comms || []).forEach((c: any) => {
        counts[c.item_id] = (counts[c.item_id] || 0) + 1;
      });
      setItemCommCounts(counts);

      // Fetch notes for all items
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

  useEffect(() => { fetchData(); }, [tripId]);

  // Fetch card info when trip loads
  useEffect(() => {
    if (trip?.client_id) {
      fetchCardInfo(trip.client_id);
    }
  }, [trip?.client_id]);

  const fetchCardInfo = async (clientId: string) => {
    setLoadingCard(true);
    try {
      const { data, error } = await supabase.functions.invoke("get-card-info", {
        body: { client_id: clientId },
      });
      if (!error && data) setCardInfo(data);
    } catch (e) {
      console.error("Failed to fetch card info:", e);
    }
    setLoadingCard(false);
  };

  const handleSaveCard = async () => {
    if (!trip) return;
    setLoadingCard(true);
    try {
      const { data, error } = await supabase.functions.invoke("save-card", {
        body: { client_id: trip.client_id },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Failed to initiate card setup");
    }
    setLoadingCard(false);
  };

  const handleChargeMarkup = async (itemIds: string[]) => {
    setChargingMarkup(true);
    try {
      const { data, error } = await supabase.functions.invoke("charge-markup", {
        body: { item_ids: itemIds },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Charged $${data.charged_amount.toFixed(2)} CAD for ${data.items_charged} item(s)`);
      fetchData();
    } catch (e: any) {
      toast.error(e.message || "Failed to charge markup");
    }
    setChargingMarkup(false);
  };

  const ADMIN_ADDONS = [
    { id: "accommodation", label: "Accommodation Sourcing", price: 300, hasQty: false },
    { id: "transportation", label: "Transportation Sourcing", price: 300, hasQty: false },
    { id: "extra_days", label: "Extra Days", price: 95, hasQty: true, unit: "/day" },
    { id: "extra_people", label: "Extra People", price: 15, hasQty: true, unit: "/guest" },
  ];

  const toggleAddonSelection = (id: string) => {
    setSelectedAddons((prev) => {
      const copy = { ...prev };
      if (id in copy) { delete copy[id]; } else { copy[id] = 1; }
      return copy;
    });
  };

  const addonTotal = ADMIN_ADDONS
    .filter((a) => a.id in selectedAddons)
    .reduce((s, a) => s + a.price * (selectedAddons[a.id] || 1), 0);

  const handleChargeAddons = async () => {
    if (!trip) return;
    setChargingAddon(true);
    try {
      const addons = Object.entries(selectedAddons).map(([id, quantity]) => ({ id, quantity }));
      const { data, error } = await supabase.functions.invoke("charge-addon", {
        body: { client_id: trip.client_id, trip_id: trip.id, addons },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Charged $${data.charged_amount.toFixed(2)} CAD — ${data.description}`);
      setShowAddonDialog(false);
      setSelectedAddons({});
      fetchData();
    } catch (e: any) {
      toast.error(e.message || "Failed to charge add-ons");
    }
    setChargingAddon(false);
  };

  // --- Trip file upload/delete ---
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !tripId || !user) return;
    setUploadingFile(true);
    for (const file of Array.from(files)) {
      const ext = file.name.split('.').pop();
      const path = `${tripId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage.from("itinerary-files").upload(path, file);
      if (uploadError) {
        toast.error(`Failed to upload ${file.name}`);
        continue;
      }
      await (supabase.from("trip_files" as any) as any).insert({
        trip_id: tripId,
        file_name: file.name,
        file_path: path,
        file_size: file.size,
        uploaded_by: user.id,
      });
    }
    setUploadingFile(false);
    e.target.value = "";
    fetchData();
    toast.success("File(s) uploaded");
  };

  const deleteTripFile = async (fileId: string, filePath: string) => {
    await supabase.storage.from("itinerary-files").remove([filePath]);
    await (supabase.from("trip_files" as any) as any).delete().eq("id", fileId);
    fetchData();
    toast.success("File deleted");
  };


  const tripHasMarkupFee = trip?.package_type?.includes("Package 2") || trip?.package_type?.includes("Package 3");

  // --- Trip edit ---
  const openEditTrip = async () => {
    if (!trip) return;
    // Fetch all clients for the selector
    const { data: cl } = await supabase.from("clients").select("id, first_name, last_name").order("first_name");
    setAllClients((cl as any[]) || []);
    setTripForm({
      name: trip.name,
      destination: trip.destination || "",
      start_date: trip.start_date || "",
      end_date: trip.end_date || "",
      package_type: trip.package_type || "",
      notes: trip.notes || "",
      budget: trip.budget?.toString() || "",
      client_id: trip.client_id,
    });
    setShowEditTrip(true);
  };

  const saveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId) return;
    setSaving(true);
    const { error } = await supabase.from("trips").update({
      name: tripForm.name.trim(),
      destination: tripForm.destination.trim() || null,
      start_date: tripForm.start_date || null,
      end_date: tripForm.end_date || null,
      package_type: tripForm.package_type || null,
      notes: tripForm.notes.trim() || null,
      budget: tripForm.budget ? parseFloat(tripForm.budget) : null,
      client_id: tripForm.client_id,
    }).eq("id", tripId);
    setSaving(false);
    if (error) { toast.error("Failed to update trip"); return; }
    toast.success("Trip updated");
    setShowEditTrip(false);
    fetchData();
  };

  const updateStatus = async (newStatus: string) => {
    const oldStatus = trip?.status;
    await supabase.from("trips").update({ status: newStatus as any }).eq("id", tripId!);
    
    // Auto-purge manual card data when trip completes
    if (newStatus === "complete") {
      await supabase.from("trips").update({
        card_holder_name: null,
        card_number_encrypted: null,
        card_expiry: null,
        card_cvv_encrypted: null,
      } as any).eq("id", tripId!);
    }

    // Send email when changing to "complete" from draft or editing
    if (newStatus === "complete" && (oldStatus === "draft" || oldStatus === "editing")) {
      try {
        await supabase.functions.invoke("notify-itinerary-complete", {
          body: { trip_id: tripId },
        });
        toast.success("Client notified by email — card details purged");
      } catch (e) {
        console.error("Failed to send notification:", e);
        toast.error("Status updated but email notification failed");
      }
    }
    
    fetchData();
  };

  // --- Item add/edit ---
  const buildItemPayload = () => ({
    title: form.title.trim(),
    item_date: form.item_date || null,
    start_time: form.start_time || null,
    end_time: form.end_time || null,
    description: form.description.trim() || null,
    location_name: form.location_name.trim() || null,
    location_address: form.location_address.trim() || null,
    location_lat: form.location_lat ? parseFloat(form.location_lat) : null,
    location_lng: form.location_lng ? parseFloat(form.location_lng) : null,
    category: form.category as any,
    confirmation_number: form.confirmation_number.trim() || null,
    cost: form.cost ? parseFloat(form.cost) : null,
    notes: form.notes.trim() || null,
    vendor_id: form.vendor_id || null,
  });

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from("itinerary_items").insert({
      trip_id: tripId!,
      ...buildItemPayload(),
      sort_order: items.length,
    });
    setSaving(false);
    setShowAdd(false);
    setForm(emptyForm);
    fetchData();
  };

  const openEdit = (item: ItineraryItem) => {
    setEditingItem(item);
    setForm({
      title: item.title,
      item_date: item.item_date || "",
      start_time: item.start_time?.slice(0, 5) || "",
      end_time: item.end_time?.slice(0, 5) || "",
      description: item.description || "",
      location_name: item.location_name || "",
      location_address: item.location_address || "",
      location_lat: item.location_lat?.toString() || "",
      location_lng: item.location_lng?.toString() || "",
      category: item.category,
      confirmation_number: item.confirmation_number || "",
      cost: item.cost?.toString() || "",
      notes: item.notes || "",
      vendor_id: item.vendor_id || "",
    });
  };

  const updateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    await supabase.from("itinerary_items").update(buildItemPayload()).eq("id", editingItem.id);
    setSaving(false);
    setEditingItem(null);
    setForm(emptyForm);
    fetchData();
  };

  const deleteItem = async (id: string) => {
    await supabase.from("itinerary_items").delete().eq("id", id);
    fetchData();
  };

  // --- Vendor quick-add ---
  const createVendorInline = async () => {
    if (!newVendorName.trim()) return;
    setSaving(true);
    const { data } = await supabase.from("vendors").insert({ name: newVendorName.trim() }).select("id").single();
    setSaving(false);
    if (data) {
      setForm({ ...form, vendor_id: data.id });
      setVendors([...vendors, { id: data.id, name: newVendorName.trim(), category: null }]);
      toast.success("Vendor created");
    }
    setNewVendorName("");
    setShowNewVendor(false);
  };

  // --- Item communications ---
  const toggleItemComms = async (itemId: string) => {
    if (expandedItemId === itemId) { setExpandedItemId(null); return; }
    setExpandedItemId(itemId);
    const { data } = await supabase
      .from("itinerary_item_communications")
      .select("id, comm_date, comm_type, subject, notes")
      .eq("item_id", itemId)
      .order("comm_date", { ascending: false });
    setItemComms((data as ItemComm[]) || []);
  };

  const addItemComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expandedItemId || !user) return;
    await supabase.from("itinerary_item_communications").insert({
      item_id: expandedItemId,
      comm_type: commForm.comm_type as any,
      subject: commForm.subject.trim() || null,
      notes: commForm.notes.trim() || null,
      user_id: user.id,
    });
    setShowAddComm(false);
    setCommForm({ comm_type: "email", subject: "", notes: "" });
    toggleItemComms(expandedItemId);
  };

  // --- Item notes ---
  const addItemNote = async (itemId: string) => {
    if (!noteForm.content.trim() || !user) return;
    setUploadingNote(true);
    let file_url: string | null = null;
    let file_name: string | null = null;

    if (noteFile) {
      const ext = noteFile.name.split('.').pop();
      const path = `${tripId}/${itemId}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("itinerary-files").upload(path, noteFile);
      if (uploadError) {
        toast.error("File upload failed");
        setUploadingNote(false);
        return;
      }
      const { data: urlData } = supabase.storage.from("itinerary-files").getPublicUrl(path);
      file_url = urlData.publicUrl;
      file_name = noteFile.name;
    }

    await (supabase.from("itinerary_item_notes" as any) as any).insert({
      item_id: itemId,
      note_type: noteForm.note_type,
      content: noteForm.content.trim(),
      file_url,
      file_name,
      user_id: user.id,
    });
    setUploadingNote(false);
    setShowAddNoteForItem(null);
    setNoteForm({ note_type: "general", content: "" });
    setNoteFile(null);
    fetchData();
  };

  const deleteItemNote = async (noteId: string) => {
    await (supabase.from("itinerary_item_notes" as any) as any).delete().eq("id", noteId);
    fetchData();
  };

  // --- Trip updates ---
  const addTripUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId || !user) return;
    setSaving(true);
    await (supabase.from("trip_updates") as any).insert({
      trip_id: tripId,
      user_id: user.id,
      title: updateForm.title.trim(),
      content: updateForm.content.trim() || null,
    });
    setSaving(false);
    setShowAddUpdate(false);
    setUpdateForm({ title: "", content: "" });
    fetchData();
  };

  const deleteTripUpdate = async (id: string) => {
    await (supabase.from("trip_updates") as any).delete().eq("id", id);
    fetchData();
  };

  // --- Maps URL ---
  const getMapsUrl = (item: ItineraryItem) => {
    if (item.location_lat && item.location_lng) return `https://www.google.com/maps?q=${item.location_lat},${item.location_lng}`;
    if (item.location_address) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_address)}`;
    if (item.location_name) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_name)}`;
    return null;
  };

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendors.find(v => v.id === vendorId)?.name || null;
  };

  if (!trip) return <p className="text-muted-foreground">Loading…</p>;

  // Group items by date
  const grouped = items.reduce<Record<string, ItineraryItem[]>>((acc, item) => {
    const key = item.item_date || "Unscheduled";
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  // Shared vendor selector component
  const VendorSelector = () => (
    <div className="space-y-2">
      <Select value={form.vendor_id} onValueChange={(v) => setForm({ ...form, vendor_id: v === "none" ? "" : v })}>
        <SelectTrigger>
          <SelectValue placeholder="Select vendor (optional)" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">No vendor</SelectItem>
          {vendors.map((v) => (
            <SelectItem key={v.id} value={v.id}>
              {v.name}{v.category ? ` (${v.category})` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!showNewVendor ? (
        <button type="button" onClick={() => setShowNewVendor(true)} className="text-xs text-accent hover:underline">
          + Add new vendor
        </button>
      ) : (
        <div className="flex gap-2">
          <Input placeholder="Vendor name" value={newVendorName} onChange={(e) => setNewVendorName(e.target.value)} className="text-sm" />
          <Button type="button" size="sm" onClick={createVendorInline} disabled={saving}>Add</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => { setShowNewVendor(false); setNewVendorName(""); }}>Cancel</Button>
        </div>
      )}
    </div>
  );

  // Shared item form fields
  const ItemFormFields = () => (
    <>
      <Input placeholder="Title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Date</label>
          <Input type="date" value={form.item_date} onChange={(e) => setForm({ ...form, item_date: e.target.value })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Start</label>
          <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">End</label>
          <Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
        </div>
      </div>
      <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <VendorSelector />
      <Input placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      <Input placeholder="Location name" value={form.location_name} onChange={(e) => setForm({ ...form, location_name: e.target.value })} />
      <Input placeholder="Address" value={form.location_address} onChange={(e) => setForm({ ...form, location_address: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder="Latitude" type="number" step="any" value={form.location_lat} onChange={(e) => setForm({ ...form, location_lat: e.target.value })} />
        <Input placeholder="Longitude" type="number" step="any" value={form.location_lng} onChange={(e) => setForm({ ...form, location_lng: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Input placeholder="Confirmation #" value={form.confirmation_number} onChange={(e) => setForm({ ...form, confirmation_number: e.target.value })} />
        <Input placeholder="Cost" type="number" step="0.01" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} />
      </div>
      <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
    </>
  );

  return (
    <div>
      <Link to={`/admin/clients/${trip.client_id}`} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Client
      </Link>

      {/* Trip header */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-serif font-medium text-foreground">{trip.name}</h1>
            {trip.destination && <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {trip.destination}</p>}
            {trip.package_type && <p className="text-xs text-accent font-sans mt-1">{trip.package_type}</p>}
            {trip.notes && <p className="text-sm text-muted-foreground mt-2 italic">{trip.notes}</p>}
          </div>
          <div className="flex items-center gap-3">
            <select
              value={trip.status}
              onChange={(e) => updateStatus(e.target.value)}
              className="px-3 py-1.5 border border-input rounded-sm text-sm bg-background font-sans"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.replace("_", " ")}</option>
              ))}
            </select>
            <Button variant="outline" size="sm" onClick={openEditTrip} className="gap-2">
              <Pencil className="w-4 h-4" /> Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={generatingPdf}
              onClick={async () => {
                setGeneratingPdf(true);
                // Open window synchronously to avoid popup blocker
                const printWindow = window.open("", "_blank");
                if (printWindow) {
                  printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:#666'>Generating PDF…</p></body></html>");
                }
                try {
                  const { data, error } = await supabase.functions.invoke("generate-itinerary-pdf", { body: { tripId: trip.id } });
                  if (error) throw error;
                  const html = data.html || atob(data.pdf);
                  if (printWindow) {
                    printWindow.document.open();
                    printWindow.document.write(html);
                    printWindow.document.close();
                    setTimeout(() => printWindow.print(), 500);
                  }
                } catch (e: any) {
                  toast.error(e.message || "Failed to generate PDF");
                  if (printWindow) {
                    printWindow.document.open();
                    printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:red'>Failed to generate PDF.</p></body></html>");
                    printWindow.document.close();
                  }
                }
                setGeneratingPdf(false);
              }}
              className="gap-2"
            >
              {generatingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} PDF
            </Button>
          </div>
        </div>

        {/* Date & Countdown + Client Info Row */}
        <div className="mt-5 pt-5 border-t border-border grid sm:grid-cols-2 gap-5">
          {/* Trip Dates & Countdown */}
          <div className="flex items-start gap-4">
            <div className="p-2.5 bg-accent/10 rounded-sm">
              <Calendar className="w-5 h-5 text-accent" />
            </div>
            <div>
              {trip.start_date ? (
                <>
                  <p className="text-base font-sans font-semibold text-foreground">
                    {new Date(trip.start_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                    {trip.end_date && ` — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`}
                  </p>
                  {(() => {
                    // Use UTC-based date math to avoid timezone off-by-one errors
                    const now = new Date();
                    const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
                    const [sy, sm, sd] = trip.start_date.split('-').map(Number);
                    const startUTC = Date.UTC(sy, sm - 1, sd);
                    const diffDays = Math.round((startUTC - todayUTC) / (1000 * 60 * 60 * 24));
                    if (diffDays > 0) {
                      return <p className="text-sm font-sans font-semibold text-accent mt-0.5">{diffDays} day{diffDays !== 1 ? 's' : ''} away</p>;
                    } else if (diffDays === 0) {
                      return <p className="text-sm font-sans font-semibold text-accent mt-0.5">Trip starts today!</p>;
                    } else {
                      const end = trip.end_date ? trip.end_date : trip.start_date;
                      const [ey, em, ed] = end.split('-').map(Number);
                      const endUTC = Date.UTC(ey, em - 1, ed);
                      const endDiff = Math.round((endUTC - todayUTC) / (1000 * 60 * 60 * 24));
                      if (endDiff >= 0) {
                        return <p className="text-sm font-sans font-semibold text-green-600 mt-0.5">Currently on trip</p>;
                      }
                      return <p className="text-sm text-muted-foreground mt-0.5">Trip completed</p>;
                    }
                  })()}
                  {trip.start_date && trip.end_date && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {Math.ceil((new Date(trip.end_date + 'T00:00:00').getTime() - new Date(trip.start_date + 'T00:00:00').getTime()) / (1000 * 60 * 60 * 24)) + 1} days / {Math.ceil((new Date(trip.end_date + 'T00:00:00').getTime() - new Date(trip.start_date + 'T00:00:00').getTime()) / (1000 * 60 * 60 * 24))} nights
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No dates set</p>
              )}
            </div>
          </div>

          {/* Client Contact Info */}
          {clientInfo && (
            <div className="flex items-start gap-4">
              <div className="p-2.5 bg-accent/10 rounded-sm">
                <User className="w-5 h-5 text-accent" />
              </div>
              <div>
                <Link to={`/admin/clients/${clientInfo.id}`} className="text-base font-sans font-semibold text-foreground hover:text-accent transition-colors">
                  {clientInfo.first_name} {clientInfo.last_name}
                </Link>
                {clientInfo.email && (
                  <a href={`mailto:${clientInfo.email}`} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1.5 mt-0.5">
                    <Mail className="w-3.5 h-3.5" /> {clientInfo.email}
                  </a>
                )}
                {clientInfo.phone && (
                  <a href={`tel:${clientInfo.phone}`} className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1.5 mt-0.5">
                    <Phone className="w-3.5 h-3.5" /> {clientInfo.phone}
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Trip Updates Section */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <Bell className="w-4 h-4 text-accent" /> Trip Updates
          </h2>
          <Button size="sm" variant="outline" onClick={() => setShowAddUpdate(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Add Update
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mb-4">Updates posted here are visible to the client on their trip page.</p>
        {tripUpdates.length === 0 ? (
          <p className="text-muted-foreground text-sm">No updates yet.</p>
        ) : (
          <div className="space-y-3">
            {tripUpdates.map((u) => (
              <div key={u.id} className="bg-muted/30 border border-border rounded-sm p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-sans font-medium text-foreground">{u.title}</h4>
                    {u.content && <p className="text-sm text-muted-foreground mt-1">{u.content}</p>}
                    <p className="text-xs text-muted-foreground mt-2">
                      {new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                  <button onClick={() => deleteTripUpdate(u.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 mb-3">
              <CreditCard className="w-4 h-4 text-accent" /> Card on File
            </h2>
            {loadingCard ? (
              <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Checking...</p>
            ) : cardInfo?.has_card ? (
              <div className="flex items-center gap-3">
                <span className="text-sm font-mono bg-muted px-3 py-1.5 rounded-sm text-foreground">
                  {cardInfo.brand?.toUpperCase()} •••• {cardInfo.last4}
                  {cardInfo.exp_month && ` — ${cardInfo.exp_month}/${cardInfo.exp_year}`}
                </span>
                <Button variant="outline" size="sm" onClick={handleSaveCard} disabled={loadingCard}>
                  Update Card
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <p className="text-sm text-muted-foreground">No card saved for this client.</p>
                <Button size="sm" onClick={handleSaveCard} disabled={loadingCard} className="gap-2">
                  <CreditCard className="w-3.5 h-3.5" /> Save Card
                </Button>
              </div>
            )}
          </div>

          {/* Markup summary */}
          {tripHasMarkupFee && (
            <div className="text-right">
              <h3 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 justify-end mb-2">
                <Percent className="w-4 h-4 text-accent" /> 15% Management Fee
              </h3>
              {(() => {
                const uncharged = items.filter(i => !i.markup_applied && i.cost && i.cost > 0);
                const charged = items.filter(i => i.markup_applied);
                const unchargedTotal = uncharged.reduce((s, i) => s + (i.cost || 0) * 0.15, 0);
                const chargedTotal = charged.reduce((s, i) => s + (i.markup_amount || 0), 0);
                return (
                  <div className="space-y-1">
                    {charged.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        <CheckCircle2 className="w-3 h-3 inline mr-1 text-accent" />
                        {charged.length} item(s) charged — ${chargedTotal.toFixed(2)}
                      </p>
                    )}
                    {uncharged.length > 0 && (
                      <div className="flex items-center gap-2 justify-end">
                        <p className="text-xs text-muted-foreground">
                          {uncharged.length} item(s) pending — ${unchargedTotal.toFixed(2)}
                        </p>
                        <Button
                          size="sm"
                          variant="default"
                          disabled={chargingMarkup || !cardInfo?.has_card}
                          onClick={() => handleChargeMarkup(uncharged.map(i => i.id))}
                          className="gap-1.5 text-xs"
                        >
                          {chargingMarkup ? <Loader2 className="w-3 h-3 animate-spin" /> : <DollarSign className="w-3.5 h-3.5" />}
                          Charge All
                        </Button>
                      </div>
                    )}
                    {uncharged.length > 0 && !cardInfo?.has_card && (
                      <p className="text-[10px] text-destructive">Save a card first to charge fees</p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>

        {/* Add Services button */}
        <div className="mt-4 pt-4 border-t border-border">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowAddonDialog(true)}
            disabled={!cardInfo?.has_card}
            className="gap-2"
          >
            <ShoppingBag className="w-4 h-4" /> Add Services & Charge Card
          </Button>
          {!cardInfo?.has_card && (
            <p className="text-[10px] text-destructive mt-1">Save a Stripe card first to charge add-ons</p>
          )}
        </div>
      </div>

      {/* Add-on Charge Dialog */}
      <Dialog open={showAddonDialog} onOpenChange={setShowAddonDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Add Services & Charge Card</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">Select add-ons to charge to the client's card on file.</p>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            {ADMIN_ADDONS.map((addon) => {
              const isSelected = addon.id in selectedAddons;
              const qty = selectedAddons[addon.id] || 1;
              return (
                <div key={addon.id}>
                  <button
                    type="button"
                    onClick={() => toggleAddonSelection(addon.id)}
                    className={`w-full text-left p-4 rounded-sm border-2 transition-all ${
                      isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-sans font-semibold text-foreground">{addon.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-accent">${addon.price} CAD{addon.hasQty ? addon.unit : ""}</span>
                        {isSelected && <Check className="w-4 h-4 text-accent" />}
                      </div>
                    </div>
                  </button>
                  {isSelected && addon.hasQty && (
                    <div className="flex items-center gap-3 mt-2 ml-4">
                      <label className="text-xs font-sans text-muted-foreground">Qty:</label>
                      <button type="button" onClick={() => setSelectedAddons((p) => ({ ...p, [addon.id]: Math.max(1, qty - 1) }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                      <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                      <button type="button" onClick={() => setSelectedAddons((p) => ({ ...p, [addon.id]: qty + 1 }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                      <span className="text-xs text-muted-foreground ml-auto">${addon.price * qty} CAD</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {Object.keys(selectedAddons).length > 0 && (
            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-sans font-semibold text-foreground">Total</span>
                <span className="text-lg font-semibold text-accent">${addonTotal} CAD</span>
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                Charging {cardInfo?.brand?.toUpperCase()} •••• {cardInfo?.last4}
              </p>
              <Button
                onClick={handleChargeAddons}
                disabled={chargingAddon}
                className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
              >
                {chargingAddon ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
                {chargingAddon ? "Charging…" : `Charge $${addonTotal} CAD`}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Card on File (Vendor Bookings) */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-accent" /> Client Card (Vendor Bookings)
          </h2>
          <div className="flex gap-2">
            {(trip as any).card_number_encrypted && (
              <>
                <Button variant="outline" size="sm" onClick={() => setShowManualCardNumbers(!showManualCardNumbers)} className="gap-2">
                  {showManualCardNumbers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  {showManualCardNumbers ? "Hide" : "Show"}
                </Button>
                <Button variant="outline" size="sm" className="gap-2 text-destructive hover:text-destructive" onClick={async () => {
                  await supabase.from("trips").update({
                    card_holder_name: null,
                    card_number_encrypted: null,
                    card_expiry: null,
                    card_cvv_encrypted: null,
                  } as any).eq("id", tripId!);
                  toast.success("Card details deleted");
                  fetchData();
                }}>
                  <Trash2 className="w-4 h-4" /> Delete
                </Button>
              </>
            )}
            <Button variant="outline" size="sm" onClick={() => {
              setManualCardForm({
                card_holder_name: (trip as any).card_holder_name || "",
                card_number: (trip as any).card_number_encrypted || "",
                card_expiry: (trip as any).card_expiry || "",
                card_cvv: (trip as any).card_cvv_encrypted || "",
              });
              setShowManualCard(true);
            }} className="gap-2">
              <Pencil className="w-4 h-4" /> {(trip as any).card_number_encrypted ? "Edit" : "Add Card"}
            </Button>
          </div>
        </div>

        {(trip as any).card_number_encrypted ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm font-sans">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Cardholder</p>
              <p className="text-foreground font-medium">{(trip as any).card_holder_name || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Card Number</p>
              <p className="text-foreground font-mono font-medium">
                {showManualCardNumbers ? (trip as any).card_number_encrypted : `•••• •••• •••• ${(trip as any).card_number_encrypted.slice(-4)}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Expiry</p>
              <p className="text-foreground font-medium">{showManualCardNumbers ? ((trip as any).card_expiry || "—") : "••/••"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">CVV</p>
              <p className="text-foreground font-mono font-medium">{showManualCardNumbers ? ((trip as any).card_cvv_encrypted || "—") : "•••"}</p>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">No card saved for this trip.</p>
        )}
      </div>

      {/* Edit Manual Card Dialog */}
      <Dialog open={showManualCard} onOpenChange={setShowManualCard}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Client Card for Vendor Bookings</DialogTitle>
          </DialogHeader>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!tripId) return;
            setSavingManualCard(true);
            const { error } = await supabase.from("trips").update({
              card_holder_name: manualCardForm.card_holder_name.trim() || null,
              card_number_encrypted: manualCardForm.card_number.trim() || null,
              card_expiry: manualCardForm.card_expiry.trim() || null,
              card_cvv_encrypted: manualCardForm.card_cvv.trim() || null,
            } as any).eq("id", tripId);
            setSavingManualCard(false);
            if (error) { toast.error("Failed to save card"); return; }
            toast.success("Card saved");
            setShowManualCard(false);
            fetchData();
          }} className="space-y-4">
            <Input placeholder="Cardholder Name" value={manualCardForm.card_holder_name} onChange={(e) => setManualCardForm({ ...manualCardForm, card_holder_name: e.target.value })} />
            <Input placeholder="Card Number" value={manualCardForm.card_number} onChange={(e) => setManualCardForm({ ...manualCardForm, card_number: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="MM/YY" value={manualCardForm.card_expiry} onChange={(e) => setManualCardForm({ ...manualCardForm, card_expiry: e.target.value })} />
              <Input placeholder="CVV" value={manualCardForm.card_cvv} onChange={(e) => setManualCardForm({ ...manualCardForm, card_cvv: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground italic">⚠️ This data is stored for vendor booking purposes only. It will be automatically deleted when the trip is marked complete.</p>
            <Button type="submit" disabled={savingManualCard} className="w-full">
              {savingManualCard && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Card
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Budget Tracker */}
      {trip.budget != null && trip.budget > 0 && (
        <div className="bg-background border border-border rounded-sm p-5 mb-6">
          {(() => {
            const totalSpent = items.reduce((s, i) => s + (i.cost || 0), 0);
            const remaining = trip.budget - totalSpent;
            const pct = Math.min((totalSpent / trip.budget) * 100, 100);
            const isOver = remaining < 0;
            return (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-accent" /> Trip Budget
                  </h2>
                  <div className="text-right">
                    <span className={`text-lg font-serif font-semibold ${isOver ? 'text-destructive' : 'text-foreground'}`}>
                      ${Math.abs(remaining).toFixed(2)} {isOver ? 'over' : 'remaining'}
                    </span>
                    <span className="text-xs text-muted-foreground ml-2">
                      of ${trip.budget.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${isOver ? 'bg-destructive' : pct > 80 ? 'bg-accent' : 'bg-primary'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                  <span>Spent: ${totalSpent.toFixed(2)}</span>
                  <span>{items.filter(i => i.cost && i.cost > 0).length} item(s) with costs</span>
                </div>
              </>
            );
          })()}
        </div>
      )}

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <Calendar className="w-4 h-4 text-accent" /> Itinerary
          </h2>
          <Button size="sm" onClick={() => { setForm(emptyForm); setShowAdd(true); }} className="gap-2">
            <Plus className="w-4 h-4" /> Add Item
          </Button>
        </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">No itinerary items yet. Start building the schedule!</p>
      ) : (
        <div className="space-y-8">
          {Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b)).map(([date, dateItems]) => (
            <div key={date}>
              <div className="flex items-center gap-4 mb-4">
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
                  <h3 className="font-serif font-medium text-foreground">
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
              <div className="space-y-3 ml-2 pl-6 border-l-2 border-border">
                {dateItems.map((item) => {
                  const mapsUrl = getMapsUrl(item);
                  const vendorName = getVendorName(item.vendor_id);
                  const isExpanded = expandedItemId === item.id;
                  return (
                    <div key={item.id} className="relative bg-muted/30 border border-border rounded-sm overflow-hidden">
                      {/* Timeline dot */}
                      <div className="absolute -left-[calc(1.5rem+5px)] top-5 w-2.5 h-2.5 rounded-full bg-accent border-2 border-background" />
                      <div className="p-4 flex items-start gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="text-[10px] font-sans font-bold tracking-widest uppercase px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                              {item.category}
                            </span>
                            {item.start_time && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {item.start_time.slice(0, 5)}{item.end_time ? ` – ${item.end_time.slice(0, 5)}` : ""}
                              </span>
                            )}
                            {vendorName && (
                              <span className="text-xs text-accent font-sans">• {vendorName}</span>
                            )}
                          </div>
                          <h4 className="font-sans font-medium text-foreground">{item.title}</h4>
                          {item.description && <p className="text-sm text-muted-foreground mt-0.5">{item.description}</p>}
                          {item.location_name && (
                            <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                              <MapPin className="w-3 h-3" />
                              {mapsUrl ? (
                                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent flex items-center gap-1">
                                  {item.location_name} <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : item.location_name}
                            </p>
                          )}
                          {item.confirmation_number && <p className="text-xs text-muted-foreground mt-1">Conf: {item.confirmation_number}</p>}
                          {item.cost != null && item.cost > 0 && (
                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <p className="text-xs text-accent">${Number(item.cost).toFixed(2)}</p>
                              {tripHasMarkupFee && (
                                item.markup_applied ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent bg-accent/10 px-2 py-0.5 rounded-full">
                                    <CheckCircle2 className="w-3 h-3" /> 15% charged (${Number(item.markup_amount || 0).toFixed(2)})
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleChargeMarkup([item.id])}
                                    disabled={chargingMarkup || !cardInfo?.has_card}
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-accent bg-muted px-2 py-0.5 rounded-full transition-colors disabled:opacity-50"
                                  >
                                    <Percent className="w-3 h-3" /> Charge 15% (${(item.cost * 0.15).toFixed(2)})
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-2 shrink-0">
                          <button onClick={() => openEdit(item)} className="text-muted-foreground hover:text-accent transition-colors">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => deleteItem(item.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Item Notes - visually prominent */}
                      {(itemNotes[item.id] || []).length > 0 && (
                        <div className="px-4 pb-2 space-y-2">
                          {(itemNotes[item.id] || []).map((note) => {
                            const noteType = NOTE_TYPES.find(t => t.value === note.note_type) || NOTE_TYPES[2];
                            const NoteIcon = noteType.icon;
                            return (
                              <div
                                key={note.id}
                                className={`border-l-4 ${noteType.color} bg-muted/50 rounded-r-sm px-3 py-2 group/note`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2 min-w-0">
                                    <NoteIcon className={`w-4 h-4 mt-0.5 shrink-0 ${note.note_type === 'important' ? 'text-destructive' : 'text-muted-foreground'}`} />
                                    <div className="min-w-0">
                                      <span className={`text-[10px] font-bold tracking-widest uppercase ${note.note_type === 'important' ? 'text-destructive' : 'text-muted-foreground'}`}>
                                        {noteType.label}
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
                                      <p className="text-[10px] text-muted-foreground mt-1">
                                        {new Date(note.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                                      </p>
                                    </div>
                                  </div>
                                  <button onClick={() => deleteItemNote(note.id)} className="opacity-0 group-hover/note:opacity-100 text-muted-foreground hover:text-destructive transition-all shrink-0">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Add note form inline */}
                      {showAddNoteForItem === item.id && (
                        <div className="px-4 pb-3">
                          <div className="border border-border rounded-sm p-3 space-y-2 bg-muted/20">
                            <div className="flex gap-2">
                              <select
                                value={noteForm.note_type}
                                onChange={(e) => setNoteForm({ ...noteForm, note_type: e.target.value })}
                                className="px-2 py-1.5 border border-input rounded-sm text-xs bg-background"
                              >
                                {NOTE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                              </select>
                              <label className="flex items-center gap-1 text-xs text-muted-foreground cursor-pointer hover:text-accent">
                                <Paperclip className="w-3.5 h-3.5" />
                                {noteFile ? noteFile.name : "Attach file"}
                                <input type="file" className="hidden" onChange={(e) => setNoteFile(e.target.files?.[0] || null)} />
                              </label>
                              {noteFile && (
                                <button onClick={() => setNoteFile(null)} className="text-muted-foreground hover:text-destructive">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <Textarea
                              placeholder="Note content…"
                              value={noteForm.content}
                              onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                              rows={2}
                              className="text-sm"
                            />
                            <div className="flex gap-2 justify-end">
                              <Button variant="outline" size="sm" onClick={() => { setShowAddNoteForItem(null); setNoteFile(null); }}>Cancel</Button>
                              <Button size="sm" onClick={() => addItemNote(item.id)} disabled={uploadingNote || !noteForm.content.trim()}>
                                {uploadingNote ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : null}
                                Save Note
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Bottom actions row */}
                      <div className="flex justify-between items-center px-4 pb-3">
                        <button
                          onClick={() => toggleItemComms(item.id)}
                          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Add a Comment</span>
                          {(itemCommCounts[item.id] || 0) > 0 && (
                            <span className="bg-accent/10 text-accent text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                              {itemCommCounts[item.id]}
                            </span>
                          )}
                        </button>
                        <button
                          onClick={() => { setShowAddNoteForItem(showAddNoteForItem === item.id ? null : item.id); setNoteForm({ note_type: "general", content: "" }); setNoteFile(null); }}
                          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Add Note</span>
                        </button>
                      </div>

                      {/* Item communications */}
                      {isExpanded && (
                        <div className="border-t border-border p-4 bg-muted/30">
                          <div className="flex items-center justify-between mb-3">
                            <h4 className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">Communications & Notes</h4>
                            <Button size="sm" variant="outline" onClick={() => setShowAddComm(true)} className="gap-1 text-xs">
                              <Plus className="w-3 h-3" /> Add
                            </Button>
                          </div>
                          {itemComms.length === 0 ? (
                            <p className="text-sm text-muted-foreground">No communications logged for this item.</p>
                          ) : (
                            <div className="space-y-2">
                              {itemComms.map((c) => (
                                <div key={c.id} className="bg-background border border-border rounded-sm p-3">
                                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                                    <span className="font-semibold uppercase tracking-widest">{c.comm_type}</span>
                                    <span>{new Date(c.comm_date).toLocaleDateString()}</span>
                                  </div>
                                  {c.subject && <p className="font-sans font-medium text-sm text-foreground">{c.subject}</p>}
                                  {c.notes && <p className="text-sm text-muted-foreground mt-1">{c.notes}</p>}
                                </div>
                              ))}
                            </div>
                          )}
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

      {/* Payments & Receipts Section */}
      <div className="mt-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-accent" /> Payments & Receipts
          </h2>
          <Button size="sm" onClick={() => { resetInvoiceForm(); setShowInvoiceDialog(true); }} className="gap-2">
            <Plus className="w-4 h-4" /> Create Invoice
          </Button>
        </div>
        {tripPayments.length === 0 ? (
          <p className="text-muted-foreground text-sm">No payments recorded for this trip.</p>
        ) : (
          <div className="bg-background border border-border rounded-sm overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted">
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Description</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Amount</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Method</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Status</th>
                  <th className="text-left px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Date</th>
                  <th className="text-right px-4 py-3 font-sans font-semibold text-xs tracking-widest uppercase text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tripPayments.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-sans text-foreground">{p.package_type || "—"}</td>
                    <td className="px-4 py-3 text-foreground font-medium">${Number(p.amount).toFixed(2)} {p.currency.toUpperCase()}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {p.stripe_session_id ? "Credit Card" : "eTransfer"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full ${
                        p.status === "paid" ? "bg-green-100 text-green-700" :
                        p.status === "pending" ? "bg-yellow-100 text-yellow-700" :
                        p.status === "refunded" ? "bg-blue-100 text-blue-700" :
                        "bg-muted text-muted-foreground"
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {new Date(p.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </td>
                    <td className="px-4 py-3 text-right flex items-center gap-2 justify-end">
                      {p.status === "pending" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={markingPaid === p.id}
                          onClick={async () => {
                            setMarkingPaid(p.id);
                            const { error } = await supabase.from("payments").update({ status: "paid" as any }).eq("id", p.id);
                            setMarkingPaid(null);
                            if (error) { toast.error("Failed to update"); return; }
                            toast.success("Payment marked as paid");
                            fetchData();
                          }}
                          className="gap-1.5 text-xs"
                        >
                          {markingPaid === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                          Mark Paid
                        </Button>
                      )}
                      <button
                        onClick={async () => {
                          if (!confirm("Delete this payment record?")) return;
                          const { error } = await supabase.from("payments").delete().eq("id", p.id);
                          if (error) { toast.error("Failed to delete"); return; }
                          toast.success("Payment deleted");
                          fetchData();
                        }}
                        className="text-muted-foreground hover:text-destructive transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Invoice Dialog */}
      <Dialog open={showInvoiceDialog} onOpenChange={setShowInvoiceDialog}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Create Invoice</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">Select a package and/or add-ons to build the invoice.</p>
          </DialogHeader>

          <div className="space-y-5 mt-2">
            {/* Package Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Package (optional)</label>
              <div className="space-y-2">
                {INVOICE_PACKAGES.map((pkg) => {
                  const isSelected = invoicePackage === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setInvoicePackage(isSelected ? "" : pkg.id)}
                      className={`w-full text-left p-4 rounded-sm border-2 transition-all ${
                        isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-sans font-semibold text-foreground">{pkg.label}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-accent">${pkg.price} CAD</span>
                          {isSelected && <Check className="w-4 h-4 text-accent" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Add-ons Selection */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Add-ons (optional)</label>
              <div className="space-y-2">
                {INVOICE_ADDONS.map((addon) => {
                  const isSelected = addon.id in invoiceAddons;
                  const qty = invoiceAddons[addon.id] || 1;
                  return (
                    <div key={addon.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceAddons((prev) => {
                            const copy = { ...prev };
                            if (addon.id in copy) { delete copy[addon.id]; } else { copy[addon.id] = 1; }
                            return copy;
                          });
                        }}
                        className={`w-full text-left p-4 rounded-sm border-2 transition-all ${
                          isSelected ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-sans font-semibold text-foreground">{addon.label}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-accent">${addon.price} CAD{addon.hasQty ? addon.unit : ""}</span>
                            {isSelected && <Check className="w-4 h-4 text-accent" />}
                          </div>
                        </div>
                      </button>
                      {isSelected && addon.hasQty && (
                        <div className="flex items-center gap-3 mt-2 ml-4">
                          <label className="text-xs font-sans text-muted-foreground">Qty:</label>
                          <button type="button" onClick={() => setInvoiceAddons((p) => ({ ...p, [addon.id]: Math.max(1, qty - 1) }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">−</button>
                          <span className="text-sm font-semibold w-6 text-center">{qty}</span>
                          <button type="button" onClick={() => setInvoiceAddons((p) => ({ ...p, [addon.id]: qty + 1 }))} className="w-7 h-7 rounded border border-border flex items-center justify-center text-sm hover:bg-muted">+</button>
                          <span className="text-xs text-muted-foreground ml-auto">${addon.price * qty} CAD</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Custom Line Item */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Custom Line Item (optional)</label>
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Description" value={invoiceCustomDesc} onChange={(e) => setInvoiceCustomDesc(e.target.value)} className="col-span-2 text-sm" />
                <Input type="number" step="0.01" min="0" placeholder="$ Amount" value={invoiceCustomAmount} onChange={(e) => setInvoiceCustomAmount(e.target.value)} className="text-sm" />
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <label className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground mb-2 block">Payment Method</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setInvoicePaymentMethod("etransfer")}
                  className={`p-4 rounded-sm border-2 text-left transition-all ${
                    invoicePaymentMethod === "etransfer" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                  }`}
                >
                  <DollarSign className="w-5 h-5 text-accent mb-1" />
                  <p className="font-sans font-semibold text-sm text-foreground">eTransfer</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Mark paid when received</p>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoicePaymentMethod("credit_card")}
                  className={`p-4 rounded-sm border-2 text-left transition-all ${
                    invoicePaymentMethod === "credit_card" ? "border-accent bg-accent/5" : "border-border hover:border-accent/40"
                  }`}
                >
                  <CreditCard className="w-5 h-5 text-accent mb-1" />
                  <p className="font-sans font-semibold text-sm text-foreground">Credit Card</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Charge card on file</p>
                </button>
              </div>
              {invoicePaymentMethod === "credit_card" && !cardInfo?.has_card && (
                <p className="text-xs text-destructive mt-2">⚠️ No Stripe card on file. Save a card first.</p>
              )}
            </div>

            {/* Total & Submit */}
            {invoiceTotal > 0 && (
              <div className="pt-4 border-t border-border">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-sans font-semibold text-foreground">Total</span>
                  <span className="text-lg font-semibold text-accent">${invoiceTotal.toFixed(2)} CAD</span>
                </div>
                <p className="text-xs text-muted-foreground mb-4 truncate">{invoiceDescription}</p>
                {invoicePaymentMethod === "credit_card" && cardInfo?.has_card && (
                  <p className="text-xs text-muted-foreground mb-3">Charging {cardInfo.brand?.toUpperCase()} •••• {cardInfo.last4}</p>
                )}
                <Button
                  disabled={creatingInvoice || invoiceTotal <= 0 || (invoicePaymentMethod === "credit_card" && !cardInfo?.has_card)}
                  onClick={async () => {
                    if (!trip) return;
                    setCreatingInvoice(true);

                    if (invoicePaymentMethod === "credit_card") {
                      try {
                        const { data, error } = await supabase.functions.invoke("charge-addon", {
                          body: {
                            client_id: trip.client_id,
                            trip_id: trip.id,
                            addons: [{ id: "__custom", quantity: 1, custom_amount: Math.round(invoiceTotal * 100), custom_label: invoiceDescription }],
                          },
                        });
                        if (error) throw error;
                        if (data?.error) throw new Error(data.error);
                        toast.success(`Charged $${invoiceTotal.toFixed(2)} CAD to card`);
                      } catch (err: any) {
                        toast.error(err.message || "Failed to charge card");
                        setCreatingInvoice(false);
                        return;
                      }
                    } else {
                      const { error } = await supabase.from("payments").insert({
                        client_id: trip.client_id,
                        trip_id: trip.id,
                        amount: invoiceTotal,
                        currency: "cad",
                        status: "pending" as any,
                        package_type: invoiceDescription,
                      });
                      if (error) {
                        toast.error("Failed to create invoice");
                        setCreatingInvoice(false);
                        return;
                      }
                      toast.success("Invoice created — mark as paid when eTransfer is received");
                    }

                    setCreatingInvoice(false);
                    setShowInvoiceDialog(false);
                    fetchData();
                  }}
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
                >
                  {creatingInvoice ? <Loader2 className="w-4 h-4 animate-spin" /> : invoicePaymentMethod === "credit_card" ? <CreditCard className="w-4 h-4" /> : <DollarSign className="w-4 h-4" />}
                  {creatingInvoice ? "Processing…" : invoicePaymentMethod === "credit_card" ? `Charge $${invoiceTotal.toFixed(2)} CAD` : `Create Invoice — $${invoiceTotal.toFixed(2)} CAD`}
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Trip Files Section */}
      <div className="mt-10">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <Paperclip className="w-5 h-5 text-accent" /> Trip Files
          </h2>
          <label className={`cursor-pointer ${uploadingFile ? 'pointer-events-none opacity-50' : ''}`}>
            <span className="inline-flex items-center gap-2 h-8 px-3 text-xs font-medium rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
              {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Upload File
            </span>
            <input type="file" multiple className="hidden" onChange={handleFileUpload} disabled={uploadingFile} />
          </label>
        </div>
        {tripFiles.length === 0 ? (
          <p className="text-muted-foreground text-sm">No files uploaded yet.</p>
        ) : (
          <div className="space-y-2">
            {tripFiles.map((f) => {
              const { data: urlData } = supabase.storage.from("itinerary-files").getPublicUrl(f.file_path);
              return (
                <div key={f.id} className="bg-background border border-border rounded-sm p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-accent shrink-0" />
                    <div className="min-w-0">
                      <a
                        href={urlData.publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-sans font-medium text-foreground hover:text-accent truncate block"
                      >
                        {f.file_name}
                      </a>
                      <p className="text-[10px] text-muted-foreground">
                        {f.file_size ? `${(f.file_size / 1024).toFixed(1)} KB • ` : ""}
                        {new Date(f.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a href={urlData.publicUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-accent transition-colors">
                      <Download className="w-4 h-4" />
                    </a>
                    <button onClick={() => deleteTripFile(f.id, f.file_path)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Update Dialog */}
      <Dialog open={showAddUpdate} onOpenChange={setShowAddUpdate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Add Trip Update</DialogTitle>
          </DialogHeader>
          <form onSubmit={addTripUpdate} className="space-y-3">
            <Input placeholder="Update title *" required value={updateForm.title} onChange={(e) => setUpdateForm({ ...updateForm, title: e.target.value })} />
            <Textarea placeholder="Details (optional)" value={updateForm.content} onChange={(e) => setUpdateForm({ ...updateForm, content: e.target.value })} rows={4} />
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Posting…" : "Post Update"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Item Dialog */}
      <Dialog open={showAdd} onOpenChange={setShowAdd}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">Add Itinerary Item</DialogTitle>
          </DialogHeader>
          <form onSubmit={addItem} className="space-y-3">
            <ItemFormFields />
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : "Add Item"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Item Dialog */}
      <Dialog open={!!editingItem} onOpenChange={(open) => { if (!open) { setEditingItem(null); setForm(emptyForm); } }}>
        <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Itinerary Item</DialogTitle>
          </DialogHeader>
          <form onSubmit={updateItem} className="space-y-3">
            <ItemFormFields />
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Trip Dialog */}
      <Dialog open={showEditTrip} onOpenChange={setShowEditTrip}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Trip Details</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveTrip} className="space-y-4">
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Client</label>
              <select
                value={tripForm.client_id}
                onChange={(e) => setTripForm({ ...tripForm, client_id: e.target.value })}
                className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
                required
              >
                {allClients.map((c) => (
                  <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
                ))}
              </select>
            </div>
            <Input placeholder="Trip name" required value={tripForm.name} onChange={(e) => setTripForm({ ...tripForm, name: e.target.value })} />
            <Input placeholder="Destination" value={tripForm.destination} onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">Start Date</label>
                <Input type="date" value={tripForm.start_date} onChange={(e) => setTripForm({ ...tripForm, start_date: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">End Date</label>
                <Input type="date" value={tripForm.end_date} onChange={(e) => setTripForm({ ...tripForm, end_date: e.target.value })} />
              </div>
            </div>
            <select
              value={tripForm.package_type}
              onChange={(e) => setTripForm({ ...tripForm, package_type: e.target.value })}
              className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
            >
              <option value="">Select Package (optional)</option>
              <option value="Package 1: Custom Itinerary">Package 1: Custom Itinerary</option>
              <option value="Package 2: Done-For-You">Package 2: Done-For-You</option>
              <option value="Package 3: Big Bang Concierge">Package 3: Big Bang Concierge</option>
            </select>
            <Textarea placeholder="Notes" value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} rows={3} />
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Client Budget (CAD)</label>
              <Input type="number" step="0.01" placeholder="e.g. 5000" value={tripForm.budget} onChange={(e) => setTripForm({ ...tripForm, budget: e.target.value })} />
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Trip
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Item Communication Dialog */}
      <Dialog open={showAddComm} onOpenChange={setShowAddComm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Add Communication</DialogTitle>
          </DialogHeader>
          <form onSubmit={addItemComm} className="space-y-3">
            <select value={commForm.comm_type} onChange={(e) => setCommForm({ ...commForm, comm_type: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
              <option value="email">Email</option>
              <option value="call">Call</option>
              <option value="text">Text</option>
              <option value="other">Note</option>
            </select>
            <Input placeholder="Subject" value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} />
            <Textarea placeholder="Notes / details" value={commForm.notes} onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })} rows={4} />
            <Button type="submit" className="w-full">Log Communication</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminTripDetail;
