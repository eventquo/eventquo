import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { formatPhone } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { ArrowLeft, Plus, MapPin, Clock, Trash2, ExternalLink, Pencil, MessageSquare, ChevronDown, ChevronUp, Loader2, Send, Bell, AlertTriangle, Info, RefreshCw, Paperclip, FileText, X, CreditCard, Percent, CheckCircle2, DollarSign, Download, Calendar, User, Mail, Phone, ShoppingBag, Check, Eye, EyeOff, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import ItineraryBlocksSection from "@/components/admin/ItineraryBlocksSection";
import TripVendorsSection from "@/components/admin/TripVendorsSection";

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
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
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
  const navigate = useNavigate();
  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [clientInfo, setClientInfo] = useState<ClientInfo | null>(null);
  const [associatedContacts, setAssociatedContacts] = useState<ClientInfo[]>([]);
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactSearchResults, setContactSearchResults] = useState<ClientInfo[]>([]);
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
  const [uploadingCover, setUploadingCover] = useState(false);
  const [eventBudgetTotal, setEventBudgetTotal] = useState(0);
  const [eventVendorCount, setEventVendorCount] = useState(0);
  const [orgFees, setOrgFees] = useState<{ tax_rate: number; management_fee_rate: number } | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("org_fees" as any).select("tax_rate, management_fee_rate").maybeSingle() as any);
      setOrgFees(data as any);
    })();
  }, []);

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
      supabase.from("vendors").select("id, name, category, address, latitude, longitude, phone, email, website").order("name"),
      supabase.from("trip_updates").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
      supabase.from("trip_files" as any).select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
    ]);
    setTrip(t as Trip | null);
    setItems((i as ItineraryItem[]) || []);
    setVendors((v as Vendor[]) || []);

    // Fetch primary client info
    if (t?.client_id) {
      const { data: c } = await supabase.from("clients").select("id, first_name, last_name, email, phone").eq("id", t.client_id).maybeSingle();
      setClientInfo(c as ClientInfo | null);
    }

    // Fetch associated contacts via trip_clients
    if (tripId) {
      const { data: tc } = await supabase
        .from("trip_clients")
        .select("client_id, clients:client_id(id, first_name, last_name, email, phone)")
        .eq("trip_id", tripId);
      const contacts = (tc || []).map((r: any) => r.clients).filter(Boolean) as ClientInfo[];
      setAssociatedContacts(contacts);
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

    // Auto-create management fee payment when publishing
    if (newStatus === "published" && oldStatus !== "published" && trip) {
      await createManagementFeePayment();
      
      // Invite vendors assigned to this itinerary
      try {
        await supabase.functions.invoke("invite-vendor", {
          body: { trip_id: tripId },
        });
      } catch (e) {
        console.error("Failed to invite vendors:", e);
      }
    }

    // Send email when changing to "complete" from draft or editing
    if (newStatus === "complete" && (oldStatus === "draft" || oldStatus === "editing")) {
      try {
        await supabase.functions.invoke("notify-itinerary-complete", {
          body: { trip_id: tripId },
        });
        toast.success("Contact notified by email — card details purged");
      } catch (e) {
        console.error("Failed to send notification:", e);
        toast.error("Status updated but email notification failed");
      }
    }
    
    fetchData();
  };

  const createManagementFeePayment = async () => {
    if (!trip || !tripId) return;

    const isPackage2or3 = trip.package_type?.includes("Package 2") || trip.package_type?.includes("Package 3");

    // Get itinerary items with costs
    const { data: tripItems } = await supabase
      .from("itinerary_items")
      .select("id, cost, category, markup_applied")
      .eq("trip_id", tripId);

    if (!tripItems || tripItems.length === 0) return;

    // For Package 2/3: all items with costs get 15% (dining = $15 flat)
    // For Package 1: only items that haven't had markup applied yet qualify
    const chargeableItems = tripItems.filter(item => {
      if (!item.cost || item.cost <= 0) return false;
      if (isPackage2or3) return !item.markup_applied;
      // Package 1: still charge markup on eligible items
      return !item.markup_applied;
    });

    if (chargeableItems.length === 0) return;

    // Calculate total: dining = flat $15, others = 15%
    const totalFee = chargeableItems.reduce((sum, item) => {
      const fee = item.category === "dining" ? 15 : item.cost! * 0.15;
      return sum + fee;
    }, 0);

    if (totalFee <= 0) return;

    // Build description
    const itemBreakdown = chargeableItems.map(item => {
      const fee = item.category === "dining" ? 10 : item.cost! * 0.15;
      return `$${fee.toFixed(2)}`;
    });

    const description = `15% Management Fee (${chargeableItems.length} item${chargeableItems.length > 1 ? "s" : ""}) — ${trip.package_type || "Trip"}`;

    // Check if a management fee payment already exists for this trip to avoid duplicates
    const { data: existing } = await supabase
      .from("payments")
      .select("id")
      .eq("trip_id", tripId)
      .like("package_type", "%Management Fee%");

    if (existing && existing.length > 0) {
      toast.info("Management fee payment already exists for this trip");
      return;
    }

    const { error } = await supabase.from("payments").insert({
      client_id: trip.client_id,
      trip_id: tripId,
      amount: Math.round(totalFee * 100) / 100,
      currency: "cad",
      status: "pending" as any,
      package_type: description,
    });

    if (error) {
      toast.error("Failed to create management fee payment");
    } else {
      toast.success(`Management fee of $${totalFee.toFixed(2)} CAD created — go to Payments to charge card`);
    }
  };

  // --- Item add/edit ---
  const isSingleDay = trip?.start_date && (!trip?.end_date || trip.start_date === trip.end_date);

  const buildItemPayload = () => ({
    title: form.title.trim(),
    item_date: form.item_date || (isSingleDay && trip?.start_date ? trip.start_date : null),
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
      setVendors([...vendors, { id: data.id, name: newVendorName.trim(), category: null, address: null, latitude: null, longitude: null, phone: null, email: null, website: null }]);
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

  // Shared vendor selector (inline JSX, not a component — avoids remount on state change)
  const vendorSelectorJsx = (
    <div className="space-y-2">
      <Select value={form.vendor_id} onValueChange={(v) => {
        const vendorId = v === "none" ? "" : v;
        if (vendorId) {
          const vendor = vendors.find((vn) => vn.id === vendorId);
          if (vendor) {
            setForm((prev) => ({
              ...prev,
              vendor_id: vendorId,
              title: prev.title || vendor.name,
              location_name: prev.location_name || vendor.name,
              location_address: prev.location_address || vendor.address || "",
              location_lat: prev.location_lat || (vendor.latitude != null ? String(vendor.latitude) : ""),
              location_lng: prev.location_lng || (vendor.longitude != null ? String(vendor.longitude) : ""),
              category: prev.category === "other" && vendor.category
                ? (["dining", "activity", "transport", "accommodation"].includes(vendor.category.toLowerCase()) ? vendor.category.toLowerCase() : prev.category)
                : prev.category,
            }));
            return;
          }
        }
        setForm((prev) => ({ ...prev, vendor_id: vendorId }));
      }}>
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

  // Determine if multi-day event
  const isMultiDay = trip?.start_date && trip?.end_date && trip.start_date !== trip.end_date;

  // Shared item form fields (inline JSX, not a component — prevents focus loss on keystroke)
  const itemFormFieldsJsx = (
    <>
      <Input placeholder="Title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      <div className={`grid ${isMultiDay ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
        {isMultiDay && (
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Date</label>
            <Input type="date" value={form.item_date} min={trip?.start_date || undefined} max={trip?.end_date || undefined} onChange={(e) => setForm({ ...form, item_date: e.target.value })} />
          </div>
        )}
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">Start Time</label>
          <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
          <Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
        </div>
      </div>
      <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {vendorSelectorJsx}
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
      
    </>
  );

  const handleCoverPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tripId) return;
    setUploadingCover(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `cover-photos/${tripId}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("itinerary-files").upload(path, file, { upsert: true });
      if (uploadErr) throw uploadErr;
      const { data: urlData } = supabase.storage.from("itinerary-files").getPublicUrl(path);
      const publicUrl = urlData.publicUrl + "?t=" + Date.now();
      await supabase.from("trips").update({ cover_photo_url: publicUrl } as any).eq("id", tripId);
      toast.success("Cover photo updated");
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to upload cover photo");
    }
    setUploadingCover(false);
    e.target.value = "";
  };

  const removeCoverPhoto = async () => {
    if (!tripId) return;
    await supabase.from("trips").update({ cover_photo_url: null } as any).eq("id", tripId);
    toast.success("Cover photo removed");
    fetchData();
  };

  return (
    <div>
      <Link to="/admin/trips" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Trips
      </Link>

      {/* Cover Photo */}
      <div className="relative mb-6 rounded-sm overflow-hidden border border-border group">
        {trip.cover_photo_url ? (
          <div className="relative h-48 bg-cover bg-center" style={{ backgroundImage: `url(${trip.cover_photo_url})` }}>
            <div className="absolute inset-0 bg-black/20 group-hover:bg-black/40 transition-colors" />
            <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <label className="cursor-pointer">
                <span className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-md bg-background text-foreground hover:bg-muted transition-colors shadow-sm">
                  {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />} Change
                </span>
                <input type="file" accept="image/*" className="hidden" onChange={handleCoverPhotoUpload} disabled={uploadingCover} />
              </label>
              <Button size="sm" variant="destructive" onClick={removeCoverPhoto} className="h-8 text-xs gap-1.5">
                <X className="w-3.5 h-3.5" /> Remove
              </Button>
            </div>
          </div>
        ) : (
          <label className="cursor-pointer flex items-center justify-center gap-2 h-32 bg-muted/50 hover:bg-muted transition-colors text-muted-foreground">
            {uploadingCover ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
            <span className="text-sm font-sans">Upload Cover Photo</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleCoverPhotoUpload} disabled={uploadingCover} />
          </label>
        )}
      </div>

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
              onClick={async () => {
                if (!window.confirm("Delete this trip and all associated data? This cannot be undone.")) return;
                await supabase.from("trips").delete().eq("id", trip.id);
                toast.success("Trip deleted");
                navigate(`/admin/clients/${trip.client_id}`);
              }}
              className="gap-2 text-destructive hover:text-destructive"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </Button>
          </div>
        </div>

        {/* Date & Countdown + Contact Info Row */}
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

          {/* Contacts */}
          <div className="flex items-start gap-4">
            <div className="p-2.5 bg-accent/10 rounded-sm">
              <User className="w-5 h-5 text-accent" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-sans font-semibold tracking-widest uppercase text-muted-foreground">Contacts</span>
                <Button size="sm" variant="ghost" onClick={async () => {
                  const { data } = await supabase.from("clients").select("id, first_name, last_name, email, phone").order("first_name");
                  const existingIds = new Set([trip.client_id, ...associatedContacts.map(c => c.id)]);
                  setContactSearchResults(((data as ClientInfo[]) || []).filter(c => !existingIds.has(c.id)));
                  setShowAddContact(true);
                }} className="gap-1 text-xs h-7 px-2">
                  <Plus className="w-3 h-3" /> Add
                </Button>
              </div>

              {/* Primary contact */}
              {clientInfo && (
                <div className="mb-2">
                  <Link to={`/admin/clients/${clientInfo.id}`} className="text-sm font-sans font-semibold text-foreground hover:text-accent transition-colors">
                    {clientInfo.first_name} {clientInfo.last_name}
                  </Link>
                  <span className="text-[10px] font-sans font-semibold tracking-widest uppercase text-muted-foreground ml-2">Primary</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                    {clientInfo.email && (
                      <a href={`mailto:${clientInfo.email}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                        <Mail className="w-3 h-3" /> {clientInfo.email}
                      </a>
                    )}
                    {clientInfo.phone && (
                      <a href={`tel:${clientInfo.phone}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {formatPhone(clientInfo.phone)}
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Associated contacts */}
              {associatedContacts.map((contact) => (
                <div key={contact.id} className="mb-2 group flex items-start justify-between">
                  <div>
                    <Link to={`/admin/clients/${contact.id}`} className="text-sm font-sans font-semibold text-foreground hover:text-accent transition-colors">
                      {contact.first_name} {contact.last_name}
                    </Link>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                      {contact.email && (
                        <a href={`mailto:${contact.email}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                          <Mail className="w-3 h-3" /> {contact.email}
                        </a>
                      )}
                      {contact.phone && (
                        <a href={`tel:${contact.phone}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                          <Phone className="w-3 h-3" /> {formatPhone(contact.phone)}
                        </a>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!window.confirm(`Remove ${contact.first_name} ${contact.last_name} from this event?`)) return;
                      await supabase.from("trip_clients").delete().eq("trip_id", tripId!).eq("client_id", contact.id);
                      toast.success("Contact removed");
                      fetchData();
                    }}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Add Contact Dialog */}
      <Dialog open={showAddContact} onOpenChange={setShowAddContact}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Add Contact to Event</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 mt-2 max-h-[50vh] overflow-y-auto">
            {contactSearchResults.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No other contacts available to add.</p>
            ) : (
              contactSearchResults.map((c) => (
                <button
                  key={c.id}
                  onClick={async () => {
                    await supabase.from("trip_clients").insert({ trip_id: tripId!, client_id: c.id });
                    // Send registration/notification invite
                    supabase.functions.invoke("invite-contact", {
                      body: { client_id: c.id, trip_id: tripId, trip_name: trip?.name || "" },
                    }).then(({ data, error }) => {
                      if (error) console.error("Invite failed:", error);
                      else if (data?.invited) toast.success(`Registration invite sent to ${c.email}`);
                      else if (data?.already_registered) toast.success(`${c.first_name} notified by email`);
                    }).catch(e => console.error("Invite failed:", e));
                    toast.success(`${c.first_name} ${c.last_name} added`);
                    setShowAddContact(false);
                    fetchData();
                  }}
                  className="w-full text-left p-3 rounded-sm border border-border hover:border-accent/40 transition-all"
                >
                  <span className="text-sm font-sans font-semibold text-foreground">{c.first_name} {c.last_name}</span>
                  {c.email && <span className="text-xs text-muted-foreground ml-2">{c.email}</span>}
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>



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

      {/* Management Fee Box */}
      {tripHasMarkupFee && (
        <div className="bg-background border border-border rounded-sm p-5 mb-6">
          {(() => {
            const chargeableItems = items.filter(i => i.cost && i.cost > 0);
            const alreadyCharged = items.filter(i => i.markup_applied);
            const uncharged = chargeableItems.filter(i => !i.markup_applied);

            const totalFee = chargeableItems.reduce((sum, item) => {
              const fee = item.category === "dining" ? 15 : item.cost! * 0.15;
              return sum + fee;
            }, 0);

            const chargedFee = alreadyCharged.reduce((sum, item) => {
              return sum + (item.markup_amount || 0);
            }, 0);

            const remainingFee = totalFee - chargedFee;

            // Check if end date has arrived (UTC-based)
            const today = new Date();
            const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
            let endDateReached = false;
            if (trip?.end_date) {
              const [ey, em, ed] = trip.end_date.split('-').map(Number);
              const endUTC = Date.UTC(ey, em - 1, ed);
              endDateReached = todayUTC >= endUTC;
            }

            const allCharged = uncharged.length === 0;

            return (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Percent className="w-4 h-4 text-accent" /></span> Management Fee
                  </h2>
                  {allCharged ? (
                    <span className="text-xs font-sans font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full bg-green-100 text-green-700">Charged</span>
                  ) : (
                    <span className="text-lg font-serif font-semibold text-accent">${totalFee.toFixed(2)} CAD</span>
                  )}
                </div>

                {/* Breakdown */}
                <div className="space-y-1 mb-3">
                  {chargeableItems.map((item) => {
                    const fee = item.category === "dining" ? 15 : item.cost! * 0.15;
                    return (
                      <div key={item.id} className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground truncate mr-2">
                          {item.title}
                          {item.category === "dining" && " (flat $15)"}
                          {item.markup_applied && " ✓"}
                        </span>
                        <span className={`font-medium ${item.markup_applied ? "text-muted-foreground line-through" : "text-foreground"}`}>
                          ${fee.toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {chargedFee > 0 && !allCharged && (
                  <div className="flex items-center justify-between text-xs border-t border-border pt-2 mb-2">
                    <span className="text-muted-foreground">Already charged</span>
                    <span className="font-medium text-muted-foreground">${chargedFee.toFixed(2)}</span>
                  </div>
                )}

                {!allCharged && (
                  <div className="flex items-center justify-between text-sm border-t border-border pt-2 mb-4">
                    <span className="font-sans font-semibold text-foreground">Remaining to charge</span>
                    <span className="font-semibold text-accent">${remainingFee.toFixed(2)} CAD</span>
                  </div>
                )}

                {!allCharged && !endDateReached && (
                  <p className="text-xs text-muted-foreground mb-3 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Card can be charged once the final day of the trip arrives
                    {trip?.end_date && ` (${new Date(trip.end_date + 'T00:00:00').toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })})`}
                  </p>
                )}

                {!allCharged && (
                  <Button
                    disabled={!endDateReached || chargingMarkup || !cardInfo?.has_card}
                    onClick={async () => {
                      if (!window.confirm(`Charge $${remainingFee.toFixed(2)} CAD management fee to card on file?`)) return;
                      setChargingMarkup(true);
                      try {
                        const itemIds = uncharged.map(i => i.id);
                        const { data, error } = await supabase.functions.invoke("charge-markup", {
                          body: { item_ids: itemIds },
                        });
                        if (error) throw error;
                        if (data?.error) throw new Error(data.error);
                        toast.success(`Charged $${data.charged_amount?.toFixed(2)} CAD management fee`);
                        fetchData();
                      } catch (err: any) {
                        toast.error(err.message || "Failed to charge management fee");
                      }
                      setChargingMarkup(false);
                    }}
                    className="w-full bg-accent text-accent-foreground hover:bg-accent/90 font-sans font-semibold text-xs tracking-widest uppercase gap-2"
                  >
                    {chargingMarkup ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                    {chargingMarkup ? "Charging…" : !cardInfo?.has_card ? "No Card on File" : !endDateReached ? "Available After Trip Ends" : `Charge $${remainingFee.toFixed(2)} CAD to Card`}
                  </Button>
                )}

                {allCharged && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                    Management fee of ${chargedFee.toFixed(2)} CAD has been charged
                  </p>
                )}
              </>
            );
          })()}
        </div>
      )}


      {/* Event Budget - vendor costs vs client budget */}
      {(eventBudgetTotal > 0 || (trip.budget != null && trip.budget > 0)) && (
        <div className="bg-background border border-border rounded-sm p-5 mb-6">
          {(() => {
            const budget = trip.budget || 0;
            const spent = eventBudgetTotal;
            const remaining = budget - spent;
            const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
            const isOver = remaining < 0;
            return (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><DollarSign className="w-4 h-4 text-accent" /></span> Event Budget
                  </h2>
                  <div className="text-right">
                    {budget > 0 ? (
                      <>
                        <span className={`text-lg font-serif font-semibold ${isOver ? 'text-destructive' : 'text-foreground'}`}>
                          ${Math.abs(remaining).toFixed(2)} {isOver ? 'over' : 'remaining'}
                        </span>
                        <span className="text-xs text-muted-foreground ml-2">
                          of ${budget.toFixed(2)}
                        </span>
                      </>
                    ) : (
                      <span className="text-lg font-serif font-semibold text-foreground">
                        ${spent.toFixed(2)} total
                      </span>
                    )}
                  </div>
                </div>
                {budget > 0 && (
                  <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${isOver ? 'bg-destructive' : pct > 80 ? 'bg-accent' : 'bg-primary'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
                <div className="flex justify-between mt-2 text-xs text-muted-foreground">
                  <span>Vendor costs: ${spent.toFixed(2)}</span>
                  <span>{eventVendorCount} vendor{eventVendorCount !== 1 ? "s" : ""} with costs</span>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Management Fee Box */}
      {orgFees && orgFees.management_fee_rate > 0 && eventBudgetTotal > 0 && (
        <div className="bg-background border border-border rounded-sm p-5 mb-6">
          {(() => {
            const mgmtFee = eventBudgetTotal * (orgFees.management_fee_rate / 100);
            const taxOnFee = orgFees.tax_rate > 0 ? mgmtFee * (orgFees.tax_rate / 100) : 0;
            const totalDue = mgmtFee + taxOnFee;
            return (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Percent className="w-4 h-4 text-accent" /></span>
                    Management Fee
                  </h2>
                  <span className="text-lg font-serif font-semibold text-foreground">
                    ${totalDue.toFixed(2)}
                  </span>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground mb-4">
                  <div className="flex justify-between">
                    <span>Vendor total</span>
                    <span>${eventBudgetTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Management fee ({orgFees.management_fee_rate}%)</span>
                    <span>${mgmtFee.toFixed(2)}</span>
                  </div>
                  {taxOnFee > 0 && (
                    <div className="flex justify-between">
                      <span>Tax ({orgFees.tax_rate}%)</span>
                      <span>${taxOnFee.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-medium text-foreground pt-1 border-t border-border">
                    <span>Total due</span>
                    <span>${totalDue.toFixed(2)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  {cardInfo?.has_card && (
                    <Button
                      size="sm"
                      className="gap-2"
                      disabled={chargingMarkup}
                      onClick={async () => {
                        if (!trip || !window.confirm(`Charge $${totalDue.toFixed(2)} management fee to card on file?`)) return;
                        setChargingMarkup(true);
                        try {
                          const { data, error } = await supabase.functions.invoke("charge-addon", {
                            body: {
                              client_id: trip.client_id,
                              trip_id: trip.id,
                              addons: [{ id: "management_fee", quantity: 1, custom_amount: Math.round(totalDue * 100), label: `Management Fee (${orgFees.management_fee_rate}%)` }],
                            },
                          });
                          if (error) throw error;
                          if (data?.error) throw new Error(data.error);
                          toast.success(`Charged $${totalDue.toFixed(2)} management fee`);
                          fetchData();
                        } catch (e: any) {
                          toast.error(e.message || "Failed to charge");
                        }
                        setChargingMarkup(false);
                      }}
                    >
                      <CreditCard className="w-4 h-4" /> Run Card on File
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-2"
                    onClick={async () => {
                      if (!trip) return;
                      try {
                        const { data, error } = await supabase.functions.invoke("notify-invoice", {
                          body: {
                            client_id: trip.client_id,
                            trip_id: trip.id,
                            amount: totalDue,
                            description: `Management Fee (${orgFees.management_fee_rate}%)${taxOnFee > 0 ? ` + Tax (${orgFees.tax_rate}%)` : ""}`,
                          },
                        });
                        if (error) throw error;
                        if (data?.error) throw new Error(data.error);
                        toast.success("Invoice created");
                        fetchData();
                      } catch (e: any) {
                        toast.error(e.message || "Failed to create invoice");
                      }
                    }}
                  >
                    <FileText className="w-4 h-4" /> Create Invoice
                  </Button>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Event Vendors */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <TripVendorsSection tripId={tripId!} onTotalsChange={(total, count) => { setEventBudgetTotal(total); setEventVendorCount(count); }} />
      </div>

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        {/* Day Planner (Block-based) */}
        <ItineraryBlocksSection
          tripId={tripId!}
          tripStartDate={trip.start_date}
          tripEndDate={trip.end_date}
        />
      </div>

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Calendar className="w-4 h-4 text-accent" /></span> Legacy Itinerary Items
          </h2>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={generatingPdf}
              onClick={async () => {
                setGeneratingPdf(true);
                const printWindow = window.open("", "_blank");
                if (printWindow) {
                  printWindow.document.write("<html><body><p style='font-family:sans-serif;padding:40px;color:#666'>Generating PDF…</p></body></html>");
                }
                try {
                  const { data, error } = await supabase.functions.invoke("generate-itinerary-pdf", { body: { tripId: trip!.id } });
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
            <Button size="sm" onClick={() => { setForm(emptyForm); setShowAdd(true); }} className="gap-2">
              <Plus className="w-4 h-4" /> Add Item
            </Button>
          </div>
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
                {(() => {
                  // Build timeline entries: items with end_time get split into start + end entries
                  const timelineEntries: { time: string | null; sortKey: string; type: 'start' | 'end' | 'single'; item: ItineraryItem }[] = [];
                  dateItems.forEach((item) => {
                    if (item.start_time && item.end_time) {
                      timelineEntries.push({ time: item.start_time, sortKey: item.start_time + '_0_' + item.sort_order, type: 'start', item });
                      timelineEntries.push({ time: item.end_time, sortKey: item.end_time + '_1_' + item.sort_order, type: 'end', item });
                    } else {
                      timelineEntries.push({ time: item.start_time, sortKey: (item.start_time || 'zz') + '_0_' + item.sort_order, type: 'single', item });
                    }
                  });
                  timelineEntries.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

                  return timelineEntries.map((entry, idx) => {
                    const item = entry.item;
                    const mapsUrl = getMapsUrl(item);
                    const vendorName = getVendorName(item.vendor_id);

                    // End-time entry: compact "leaves" row
                    if (entry.type === 'end') {
                      return (
                        <div key={`${item.id}-end`} className="relative bg-muted/20 border border-dashed border-border rounded-sm overflow-hidden">
                          <div className="absolute -left-[calc(1.5rem+5px)] top-4 w-2.5 h-2.5 rounded-full bg-muted-foreground/40 border-2 border-background" />
                          <div className="px-4 py-3 flex items-center gap-3">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {item.end_time!.slice(0, 5)}
                            </span>
                            <span className="text-sm text-muted-foreground">{item.title} <span className="italic">Ends</span></span>
                          </div>
                        </div>
                      );
                    }

                    // Start or single entry: full card
                    const isStartEntry = entry.type === 'start';
                    return (
                      <div key={isStartEntry ? `${item.id}-start` : item.id} className="relative bg-muted/30 border border-border rounded-sm overflow-hidden">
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
                                  {item.start_time.slice(0, 5)}
                                  {isStartEntry && <span className="italic ml-0.5">Starts</span>}
                                </span>
                              )}
                              {vendorName && (
                                <span className="text-xs text-accent font-sans">• {vendorName}</span>
                              )}
                            </div>
                            <h4 className="font-sans font-medium text-foreground">{item.title}{isStartEntry ? ' Starts' : ''}</h4>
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
                            {/* Add end time button for items without one */}
                            {!item.end_time && (
                              <button
                                onClick={() => openEdit(item)}
                                className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-accent transition-colors border border-dashed border-border rounded-sm px-2 py-1"
                              >
                                <Plus className="w-3 h-3" /> Add End Time
                              </button>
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
                        <div className="flex justify-end items-center px-4 pb-3">
                          <button
                            onClick={() => { setShowAddNoteForItem(showAddNoteForItem === item.id ? null : item.id); setNoteForm({ note_type: "general", content: "" }); setNoteFile(null); }}
                            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Add Note</span>
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Trip Files Section */}
      <div className="mt-10 bg-background border border-border rounded-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Paperclip className="w-5 h-5 text-accent" /></span> Event Files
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
                <div key={f.id} className="bg-muted/30 border border-border rounded-sm p-4 flex items-center justify-between">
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

      {/* Trip Updates Section */}
      <div className="mt-10 bg-background border border-border rounded-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><Bell className="w-4 h-4 text-accent" /></span> Event Updates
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
            {itemFormFieldsJsx}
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
            {itemFormFieldsJsx}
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
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Contact</label>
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
                <Input type="date" value={tripForm.start_date} max={tripForm.end_date || undefined} onChange={(e) => setTripForm({ ...tripForm, start_date: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">End Date</label>
                <Input type="date" value={tripForm.end_date} min={tripForm.start_date || undefined} onChange={(e) => setTripForm({ ...tripForm, end_date: e.target.value })} />
              </div>
            </div>
            <Textarea placeholder="Notes" value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} rows={3} />
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Client Budget (CAD) — for reference only</label>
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
