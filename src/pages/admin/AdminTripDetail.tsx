import { useEffect, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { formatPhone } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { ArrowLeft, Plus, MapPin, Trash2, Pencil, Loader2, Bell, AlertTriangle, Paperclip, FileText, X, CreditCard, Percent, DollarSign, Download, Calendar, CalendarDays, User, Mail, Phone, ShoppingBag, Check, ImagePlus, Eye, Link as LinkIcon, Copy, CheckSquare, LayoutGrid, Users, ThumbsUp, TrendingUp, Clock, Camera, Images, CheckCircle2, Send, Mic, Music, Radio, FolderOpen, Sparkles as SparklesIcon, Lock as LockIcon, Stamp, ListOrdered } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import ItineraryBlocksSection from "@/components/admin/ItineraryBlocksSection";
import EventBudgetSection from "@/components/admin/EventBudgetSection";
import EventBudgetBar from "@/components/admin/EventBudgetBar";
import TripAgreementsSection from "@/components/admin/TripAgreementsSection";
import TripFormsSection from "@/components/admin/TripFormsSection";
import { useCardPreferences } from "@/hooks/useCardPreferences";
import CardVisibilityToggle from "@/components/admin/CardVisibilityToggle";
import { EventStatusSelect } from "@/components/admin/EventStatusBadge";
import CreateBookingLinkDialog from "@/components/admin/CreateBookingLinkDialog";
import EventTodosSection from "@/components/admin/EventTodosSection";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import SeatingPlanSection from "@/components/admin/SeatingPlanSection";
import DesignReviewSection from "@/components/admin/DesignReviewSection";
import CustomFieldsCard from "@/components/admin/CustomFieldsCard";
import GuestListSection from "@/components/admin/GuestListSection";
import EventBudgetReport from "@/components/admin/EventBudgetReport";
import ShotListSection from "@/components/admin/ShotListSection";
import GallerySection from "@/components/admin/GallerySection";
import EventSignoffModal from "@/components/admin/EventSignoffModal";
import SneakPeekSection from "@/components/admin/SneakPeekSection";
import SessionsSection from "@/components/admin/SessionsSection";
import { useOrgPersona } from "@/hooks/useOrgPersona";
import { useEventTabResolver, useBrandLabels } from "@/hooks/useEventBrand";
import CoverPhotoHeader from "@/components/admin/CoverPhotoHeader";
import DjTechnicalRider from "@/components/admin/dj/DjTechnicalRider";
import DjMusicCuration from "@/components/admin/dj/DjMusicCuration";
import DjEmceeScript from "@/components/admin/dj/DjEmceeScript";
import DjPerformanceCues from "@/components/admin/dj/DjPerformanceCues";
import EventFilesStorage from "@/components/admin/EventFilesStorage";
import VendorUnifiedTimeline from "@/components/admin/VendorUnifiedTimeline";
import OfficiantDiscoverySection from "@/components/admin/officiant/OfficiantDiscoverySection";
import CeremonyScriptSection from "@/components/admin/officiant/CeremonyScriptSection";
import VowVaultSection from "@/components/admin/officiant/VowVaultSection";
import MarriageLicenseSection from "@/components/admin/officiant/MarriageLicenseSection";
import CeremonyCueSheetSection from "@/components/admin/officiant/CeremonyCueSheetSection";
import RehearsalBlockingSection from "@/components/admin/officiant/RehearsalBlockingSection";
import ScriptApprovalSection from "@/components/admin/officiant/ScriptApprovalSection";

const EVENT_CARDS = [
  { key: "cover_photo", label: "Cover Photo" },
  { key: "event_header", label: "Event Header" },
  { key: "event_todos", label: "Event To-Do List" },
  { key: "event_budget", label: "Event Budget" },
  
  { key: "day_planner", label: "Itinerary Planner" },
  { key: "agreements", label: "Agreements" },
  { key: "forms", label: "Forms" },
  { key: "event_seating", label: "Event Seating" },
  { key: "design_review", label: "Design Review" },
  { key: "event_files", label: "Event Files" },
  { key: "management_fee", label: "Management Fee" },
  { key: "communications", label: "Communications" },
];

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
  profile_photo_url?: string | null;
  event_type_id?: string | null;
}

interface EventTypeOption {
  id: string;
  name: string;
  color: string;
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







const AdminTripDetail = () => {
  const { tripId } = useParams();
  const { hiddenCards, toggleCard, isVisible } = useCardPreferences("event_detail", EVENT_CARDS);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const { addons: orgAddons } = useOrgAddons();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [clientInfo, setClientInfo] = useState<ClientInfo | null>(null);
  const [associatedContacts, setAssociatedContacts] = useState<ClientInfo[]>([]);
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactSearchResults, setContactSearchResults] = useState<ClientInfo[]>([]);
  const [contactSearchFilter, setContactSearchFilter] = useState("");
  const [plannerName, setPlannerName] = useState<string>("");
  const [tripVendorOptions, setTripVendorOptions] = useState<{ id: string; name: string }[]>([]);
  
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [showEditTrip, setShowEditTrip] = useState(false);
  const [editingBudgetInline, setEditingBudgetInline] = useState(false);
  const [inlineBudgetVal, setInlineBudgetVal] = useState("");
  const [savingBudgetInline, setSavingBudgetInline] = useState(false);
  const [tripForm, setTripForm] = useState({ name: "", destination: "", start_date: "", end_date: "", package_type: "", notes: "", budget: "", client_id: "", event_type_id: "" });
  const [eventTypes, setEventTypes] = useState<EventTypeOption[]>([]);
  const [isMultiDay, setIsMultiDay] = useState(false);
  const [allClients, setAllClients] = useState<{ id: string; first_name: string; last_name: string }[]>([]);
  const [showBookingLink, setShowBookingLink] = useState(false);
  const [bookingLinks, setBookingLinks] = useState<any[]>([]);
  const [editingBookingLink, setEditingBookingLink] = useState<any | null>(null);
  const [showBudgetReport, setShowBudgetReport] = useState(false);




  // Card on file & markup
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);
  const [chargingMarkup, setChargingMarkup] = useState(false);
  const [showAddonDialog, setShowAddonDialog] = useState(false);
  const [selectedAddons, setSelectedAddons] = useState<Record<string, number>>({});
  const [chargingAddon, setChargingAddon] = useState(false);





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
  const [eventBudgetPaid, setEventBudgetPaid] = useState(0);
  const [eventBudgetEstimated, setEventBudgetEstimated] = useState(0);
  const [eventVendorCount, setEventVendorCount] = useState(0);
  const [orgFees, setOrgFees] = useState<{ tax_rate: number; management_fee_rate: number } | null>(null);
  const [mgmtFeeData, setMgmtFeeData] = useState<{ totalFee: number; itemCount: number; items: { id: string; title: string; cost: number; fee: number; category: string }[] } | null>(null);
  const [mgmtFeeExists, setMgmtFeeExists] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await (supabase.from("org_fees" as any).select("tax_rate, management_fee_rate").maybeSingle() as any);
      setOrgFees(data as any);
    })();
  }, []);

  const [saving, setSaving] = useState(false);
  const [doubleBookings, setDoubleBookings] = useState<{ id: string; name: string }[]>([]);
  const [doubleBookingDismissed, setDoubleBookingDismissed] = useState(false);

  const fetchData = async () => {
    if (!tripId) return;
    const [{ data: t }, { data: v }, { data: tf }] = await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).maybeSingle(),
      supabase.from("vendors").select("id, name, category, address, latitude, longitude, phone, email, website").order("name"),
      supabase.from("trip_files" as any).select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any,
    ]);
    setTrip(t as Trip | null);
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
      const contacts = (tc || []).map((r: any) => r.clients).filter(Boolean).filter((c: ClientInfo) => c.id !== t?.client_id) as ClientInfo[];
      setAssociatedContacts(contacts);
    }
    
    setTripFiles((tf as TripFile[]) || []);

    // Fetch booking links
    if (tripId) {
      const { data: bl } = await (supabase.from("booking_links" as any).select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any);
      setBookingLinks(bl || []);
    }

    // Fetch trip vendors for todo assignment
    if (tripId) {
      const { data: tv } = await supabase
        .from("trip_vendors")
        .select("vendor_id, vendors:vendor_id(id, name)")
        .eq("trip_id", tripId);
      setTripVendorOptions((tv || []).map((r: any) => r.vendors).filter(Boolean));
    }
  };


  useEffect(() => { fetchData(); }, [tripId]);

  // Detect double bookings (other events in same org with overlapping dates)
  useEffect(() => {
    if (!trip?.start_date || !orgId || !tripId) {
      setDoubleBookings([]);
      return;
    }
    const start = trip.start_date;
    const end = trip.end_date || trip.start_date;
    (async () => {
      const { data } = await supabase
        .from("trips")
        .select("id, name, start_date, end_date")
        .eq("org_id", orgId)
        .neq("id", tripId)
        .lte("start_date", end)
        .gte("end_date", start);
      const conflicts = (data || []).map((r: any) => ({ id: r.id, name: r.name }));
      // Also catch trips with null end_date covered by lte alone
      const { data: nullEnd } = await supabase
        .from("trips")
        .select("id, name, start_date, end_date")
        .eq("org_id", orgId)
        .neq("id", tripId)
        .is("end_date", null)
        .gte("start_date", start)
        .lte("start_date", end);
      const merged = [...conflicts, ...((nullEnd || []).map((r: any) => ({ id: r.id, name: r.name })))];
      const unique = Array.from(new Map(merged.map(c => [c.id, c])).values());
      setDoubleBookings(unique);
    })();
  }, [trip?.start_date, trip?.end_date, orgId, tripId]);

  // Restore dismissed flag from localStorage
  useEffect(() => {
    if (!tripId) return;
    setDoubleBookingDismissed(localStorage.getItem(`db-alert-dismissed-${tripId}`) === "1");
  }, [tripId]);

  // Fetch planner name
  useEffect(() => {
    if (!user) return;
    supabase.from("profiles").select("full_name, first_name, last_name").eq("id", user.id).single().then(({ data }) => {
      if (data) {
        setPlannerName(data.full_name || [data.first_name, data.last_name].filter(Boolean).join(" ") || "Planner");
      }
    });
  }, [user]);

  // Fetch card info when trip loads
  useEffect(() => {
    if (trip?.client_id) {
      fetchCardInfo(trip.client_id);
    }
  }, [trip?.client_id]);

  // Calculate management fee when trip or vendors change
  const fetchMgmtFeeData = async () => {
    if (!tripId || !trip || (trip as any).mgmt_fee_enabled === false) {
      setMgmtFeeData(null);
      return;
    }

    // Fetch trip vendors with costs
    const { data: tripVendors } = await supabase
      .from("trip_vendors")
      .select("cost, charge_mgmt_fee, companies:vendor_id(name)")
      .eq("trip_id", tripId);

    // Fetch itinerary items with costs
    const { data: tripItems } = await supabase
      .from("itinerary_items")
      .select("id, title, cost, category, markup_applied")
      .eq("trip_id", tripId);

    // Check if management fee payment already exists
    const { data: existing } = await supabase
      .from("payments")
      .select("id")
      .eq("trip_id", tripId)
      .like("package_type", "%Management Fee%");
    setMgmtFeeExists((existing || []).length > 0);

    const feeRate = orgFees?.management_fee_rate ?? 15;
    const items: { id: string; title: string; cost: number; fee: number; category: string }[] = [];

    // Add vendor-based fees
    const chargeableVendors = (tripVendors || []).filter(v => v.charge_mgmt_fee && v.cost && v.cost > 0);
    for (const v of chargeableVendors) {
      const vendorName = (v as any).vendors?.name || "Company";
      items.push({
        id: `vendor-${vendorName}`,
        title: vendorName,
        cost: v.cost!,
        fee: v.cost! * (feeRate / 100),
        category: "vendor",
      });
    }

    // Add itinerary item-based fees (that aren't already charged)
    const chargeableItems = (tripItems || []).filter(item => item.cost && item.cost > 0 && !item.markup_applied);
    for (const item of chargeableItems) {
      items.push({
        id: item.id,
        title: item.title,
        cost: item.cost!,
        fee: item.category === "dining" ? 15 : item.cost! * (feeRate / 100),
        category: item.category,
      });
    }

    const totalFee = items.reduce((sum, i) => sum + i.fee, 0);
    setMgmtFeeData({ totalFee, itemCount: items.length, items });
  };

  useEffect(() => {
    fetchMgmtFeeData();
  }, [tripId, trip?.id, (trip as any)?.mgmt_fee_enabled, eventBudgetTotal, orgFees]);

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
    const [{ data: cl }, { data: et }] = await Promise.all([
      supabase.from("clients").select("id, first_name, last_name").order("first_name").limit(10000),
      supabase.from("event_types" as any).select("id, name, color").eq("org_id", orgId).order("sort_order") as any,
    ]);
    setAllClients((cl as any[]) || []);
    setEventTypes((et as EventTypeOption[]) || []);
    setTripForm({
      name: trip.name,
      destination: trip.destination || "",
      start_date: trip.start_date || "",
      end_date: trip.end_date || "",
      package_type: trip.package_type || "",
      notes: trip.notes || "",
      budget: trip.budget?.toString() || "",
      client_id: trip.client_id,
      event_type_id: trip.event_type_id || "",
    });
    const isMulti = !!(trip.start_date && trip.end_date && trip.start_date !== trip.end_date);
    setIsMultiDay(isMulti);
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
      end_date: isMultiDay ? (tripForm.end_date || null) : (tripForm.start_date || null),
      package_type: tripForm.package_type || null,
      notes: tripForm.notes.trim() || null,
      budget: tripForm.budget ? parseFloat(tripForm.budget) : null,
      client_id: tripForm.client_id,
      event_type_id: tripForm.event_type_id || null,
    } as any).eq("id", tripId);
    setSaving(false);
    if (error) { toast.error("Failed to update event"); return; }
    toast.success("Event updated");
    setShowEditTrip(false);
    fetchData();
  };

  const updateStatus = async (newStatus: string) => {
    const oldStatus = trip?.status;

    // Conflict detection when moving to booking or booked
    if ((newStatus === "booking" || newStatus === "booked") && trip?.start_date) {
      const { data: conflicts } = await supabase
        .from("trips")
        .select("id, name, status")
        .eq("start_date", trip.start_date)
        .in("status", ["booking", "booked"] as any[])
        .neq("id", tripId!);
      if (conflicts && conflicts.length > 0) {
        const names = conflicts.map((c: any) => c.name).join(", ");
        const proceed = window.confirm(
          `⚠️ Double Booking Warning\n\nAnother event on ${trip.start_date} already has a Booking or Booked status:\n• ${names}\n\nDo you still want to proceed?`
        );
        if (!proceed) return;
      }
    }

    await supabase.from("trips").update({ status: newStatus as any }).eq("id", tripId!);
    

    // Auto-create management fee payment when status changes to booked
    if (newStatus === "booked" && oldStatus !== "booked" && trip) {
      await createManagementFeePayment();
      
      // Invite vendors assigned to this itinerary
      try {
        await supabase.functions.invoke("invite-vendor", {
          body: { trip_id: tripId },
        });
      } catch (e) {
        console.error("Failed to invite companies:", e);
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

    const description = `15% Management Fee (${chargeableItems.length} item${chargeableItems.length > 1 ? "s" : ""}) — ${trip.package_type || "Event"}`;

    // Check if a management fee payment already exists for this trip to avoid duplicates
    const { data: existing } = await supabase
      .from("payments")
      .select("id")
      .eq("trip_id", tripId)
      .like("package_type", "%Management Fee%");

    if (existing && existing.length > 0) {
      toast.info("Management fee payment already exists for this event");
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

  const handleProfilePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tripId) return;
    setUploadingCover(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `profile-photos/${tripId}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("itinerary-files").upload(path, file, { upsert: true });
      if (uploadErr) throw uploadErr;
      const { data: urlData } = supabase.storage.from("itinerary-files").getPublicUrl(path);
      const publicUrl = urlData.publicUrl + "?t=" + Date.now();
      await supabase.from("trips").update({ profile_photo_url: publicUrl } as any).eq("id", tripId);
      toast.success("Profile photo updated");
      fetchData();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to upload profile photo");
    }
    setUploadingCover(false);
    e.target.value = "";
  };

  const removeProfilePhoto = async () => {
    if (!tripId) return;
    await supabase.from("trips").update({ profile_photo_url: null } as any).eq("id", tripId);
    toast.success("Profile photo removed");
    fetchData();
  };


  const [activeTab, setActiveTab] = useState<"details" | "todos" | "floorplans" | "guests" | "itinerary" | "approvals" | "shot_list" | "gallery" | "sneak_peek" | "sessions" | "tech_rider" | "music" | "emcee" | "cues" | "cloud_files" | "budget" | "discovery" | "script" | "vow_vault" | "license" | "cue_sheet" | "rehearsal" | "script_approval">("details");
  const [hasStorageConnection, setHasStorageConnection] = useState(false);

  // Check if any storage integration is connected
  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const [{ data: gd }, { data: db }] = await Promise.all([
        supabase.from("google_drive_connections").select("id").eq("org_id", orgId).maybeSingle(),
        supabase.from("dropbox_connections").select("id").eq("org_id", orgId).maybeSingle(),
      ]);
      setHasStorageConnection(!!(gd || db));
    })();
  }, [orgId]);
  const { isCardHidden: isPersonaCardHidden, config: personaConfig, brands } = useOrgPersona();
  const eventBrandResolver = useEventTabResolver((trip as any)?.brand_preset_id || null);
  const brandLabels = useBrandLabels();
  const isEventTabEnabled = eventBrandResolver.isEventTabEnabled;
  // Effective preset name: per-event brand if set, else org-wide primary
  const effectivePresetName = eventBrandResolver.brandPreset?.name || personaConfig.presetName;
  const selectedBrandId = (trip as any)?.brand_preset_id || brands[0]?.id;
  const selectedBrand = brands.find((b) => b.id === selectedBrandId) || brands[0];
  const selectedBrandLabel = brandLabels[selectedBrandId] || selectedBrand?.name || "Brand";


  const [showSignoff, setShowSignoff] = useState(false);

  // Combined visibility: user preferences + persona hidden cards
  const isCardVisible = (key: string) => isVisible(key) && !isPersonaCardHidden(key);


  if (!trip) return <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div>
      <AdminPageHeader
        title={trip.name || "Event"}
        backTo="/admin/events"
        backLabel="Events"
      >
        {brands.length > 1 && (
          <Select
            value={selectedBrandId}
            onValueChange={async (v) => {
              await supabase.from("trips").update({ brand_preset_id: v } as any).eq("id", trip.id);
              setTrip({ ...(trip as any), brand_preset_id: v } as any);
            }}
          >
            <SelectTrigger className="h-8 w-auto text-xs">
              <SelectValue placeholder="Brand">{selectedBrandLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {brands.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {brandLabels[b.id] || b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button
          variant="outline"
          size="icon"
          aria-label="Preview as Client"
          onClick={() => {
            const clientId = trip?.client_id;
            navigate(`/portal?preview=true${clientId ? `&clientId=${clientId}` : ""}`);
          }}
        >
          <Eye className="w-4 h-4" />
        </Button>
        <CardVisibilityToggle cards={EVENT_CARDS} hiddenCards={hiddenCards} onToggle={toggleCard} />
      </AdminPageHeader>

      {/* Tab Bar */}
      <div className="flex justify-center mb-4 sm:mb-6 -mx-3 sm:mx-0 overflow-x-auto scrollbar-hide">
        <div className="inline-flex items-center gap-1 rounded-full bg-muted/80 border border-border/50 p-1 shadow-sm backdrop-blur-sm">
          {(() => {
            const bc = trip.status === "booked" || trip.status === "complete";
            const allTabs = [
              ...(isEventTabEnabled("details") ? [{ key: "details" as const, label: "Event Details", icon: Calendar }] : []),
              ...(bc && isCardVisible("event_budget") && effectivePresetName !== "PhotoQuo" ? [{ key: "budget" as const, label: "Budget", icon: DollarSign }] : []),
              ...(bc && orgAddons.event_todos && isEventTabEnabled("todos") ? [{ key: "todos" as const, label: effectivePresetName === "CoachQuo" ? "Action Items" : "To-Dos", icon: CheckSquare }] : []),
              ...(isEventTabEnabled("guests") ? [{ key: "guests" as const, label: "Guest List", icon: Users }] : []),
              ...(bc && orgAddons.event_seating && isEventTabEnabled("floorplans") ? [{ key: "floorplans" as const, label: "Floor Plans", icon: LayoutGrid }] : []),
              ...(bc && isEventTabEnabled("itinerary") ? [{ key: "itinerary" as const, label: effectivePresetName === "BoothQuo" ? "Schedule" : effectivePresetName === "CoachQuo" ? "Program Plan" : "Day Planner", icon: Clock }] : []),
              ...(bc && orgAddons.design_review && isEventTabEnabled("approvals") ? [{ key: "approvals" as const, label: "Client Approvals", icon: ThumbsUp }] : []),
              ...(bc && isEventTabEnabled("shot_list") ? [{ key: "shot_list" as const, label: "Shot List", icon: Camera }] : []),
              ...(bc && isEventTabEnabled("gallery") ? [{ key: "gallery" as const, label: "Gallery", icon: Images }] : []),
              ...(bc && isEventTabEnabled("sneak_peek") ? [{ key: "sneak_peek" as const, label: "Sneak Peek", icon: Send }] : []),
              ...(bc && isEventTabEnabled("sessions") ? [{ key: "sessions" as const, label: "Sessions", icon: CalendarDays }] : []),
              ...(bc && isEventTabEnabled("tech_rider") ? [{ key: "tech_rider" as const, label: "Tech Rider", icon: Radio }] : []),
              ...(bc && isEventTabEnabled("music") ? [{ key: "music" as const, label: "Music", icon: Music }] : []),
              ...(bc && isEventTabEnabled("emcee") ? [{ key: "emcee" as const, label: "Emcee Script", icon: Mic }] : []),
              ...(bc && isEventTabEnabled("cues") ? [{ key: "cues" as const, label: "Cues", icon: Radio }] : []),
              ...(isEventTabEnabled("discovery") ? [{ key: "discovery" as const, label: "Discovery", icon: SparklesIcon }] : []),
              ...(isEventTabEnabled("script") ? [{ key: "script" as const, label: "Script", icon: FileText }] : []),
              ...(isEventTabEnabled("vow_vault") ? [{ key: "vow_vault" as const, label: "Vow Vault", icon: LockIcon }] : []),
              ...(isEventTabEnabled("license") ? [{ key: "license" as const, label: "License", icon: Stamp }] : []),
              ...(isEventTabEnabled("cue_sheet") ? [{ key: "cue_sheet" as const, label: "Cue Sheet", icon: ListOrdered }] : []),
              ...(isEventTabEnabled("rehearsal") ? [{ key: "rehearsal" as const, label: "Rehearsal", icon: Users }] : []),
              ...(isEventTabEnabled("script_approval") ? [{ key: "script_approval" as const, label: "Sign-Off", icon: CheckCircle2 }] : []),
              ...(bc && hasStorageConnection ? [{ key: "cloud_files" as const, label: "Files", icon: FolderOpen }] : []),
            ];
            const photographerOrder = ["details", "sessions", "itinerary", "shot_list", "sneak_peek", "approvals", "gallery"];
            const boothOrder = ["details", "itinerary", "approvals", "gallery"];
            const djOrder = ["details", "itinerary", "tech_rider", "music", "emcee", "cues"];
            const officiantOrder = ["details", "discovery", "script", "cue_sheet", "vow_vault", "license", "rehearsal", "script_approval"];
            const coachOrder = ["details", "discovery", "sessions", "itinerary", "todos", "approvals", "cloud_files"];
            const sorted = effectivePresetName === "PhotoQuo"
              ? [...allTabs].sort((a, b) => {
                  const ai = photographerOrder.indexOf(a.key); const bi = photographerOrder.indexOf(b.key);
                  return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
                })
              : effectivePresetName === "BoothQuo"
              ? [...allTabs].filter(t => boothOrder.includes(t.key)).sort((a, b) => {
                  const ai = boothOrder.indexOf(a.key); const bi = boothOrder.indexOf(b.key);
                  return ai - bi;
                })
              : effectivePresetName === "VibeQuo"
              ? [...allTabs].filter(t => djOrder.includes(t.key)).sort((a, b) => {
                  const ai = djOrder.indexOf(a.key); const bi = djOrder.indexOf(b.key);
                  return ai - bi;
                })
              : effectivePresetName === "AlterQuo"
              ? [...allTabs].filter(t => officiantOrder.includes(t.key)).sort((a, b) => {
                  const ai = officiantOrder.indexOf(a.key); const bi = officiantOrder.indexOf(b.key);
                  return ai - bi;
                })
              : effectivePresetName === "CoachQuo"
              ? [...allTabs].filter(t => coachOrder.includes(t.key)).sort((a, b) => {
                  const ai = coachOrder.indexOf(a.key); const bi = coachOrder.indexOf(b.key);
                  return ai - bi;
                })
              : allTabs;
            return sorted;
          })().map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                activeTab === key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sign-off modal for photographers */}
      <EventSignoffModal
        open={showSignoff}
        onOpenChange={setShowSignoff}
        eventName={trip.name}
        onSubmit={async ({ rating, notes }) => {
          await supabase.from("trips").update({ status: "complete" } as any).eq("id", tripId!);
          toast.success("Event signed off and marked complete");
          fetchData();
        }}
      />

      {activeTab === "guests" ? (
        <GuestListSection tripId={tripId!} />
      ) : activeTab === "todos" && (trip.status === "booked" || trip.status === "complete") && orgAddons.event_todos ? (
        <div className="rounded-xl border bg-card p-6">
          <EventTodosSection
            tripId={tripId!}
            clientId={trip.client_id}
            primaryContact={clientInfo}
            associatedContacts={associatedContacts}
            eventVendors={tripVendorOptions}
            plannerName={plannerName}
            eventStartDate={trip.start_date || null}
          />
        </div>
      ) : activeTab === "floorplans" && (trip.status === "booked" || trip.status === "complete") && orgAddons.event_seating ? (
        <div className="rounded-xl border bg-card p-6">
          <SeatingPlanSection tripId={tripId!} />
        </div>
      ) : activeTab === "itinerary" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <ItineraryBlocksSection
            tripId={tripId!}
            tripName={trip.name}
            tripStartDate={trip.start_date}
            tripEndDate={trip.end_date}
          />
        </div>
      ) : activeTab === "approvals" && (trip.status === "booked" || trip.status === "complete") && orgAddons.design_review ? (
        <div className="rounded-xl border bg-card p-6">
          <DesignReviewSection tripId={tripId!} />
        </div>
      ) : activeTab === "shot_list" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <ShotListSection tripId={tripId!} />
        </div>
      ) : activeTab === "gallery" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <GallerySection tripId={tripId!} />
        </div>
      ) : activeTab === "sneak_peek" && (trip.status === "booked" || trip.status === "complete") ? (
        <SneakPeekSection tripId={tripId!} />
      ) : activeTab === "sessions" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <SessionsSection tripId={tripId!} />
        </div>
      ) : activeTab === "tech_rider" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <DjTechnicalRider tripId={tripId!} />
        </div>
      ) : activeTab === "music" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <DjMusicCuration tripId={tripId!} />
        </div>
      ) : activeTab === "emcee" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <DjEmceeScript tripId={tripId!} />
        </div>
      ) : activeTab === "cues" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <DjPerformanceCues tripId={tripId!} />
        </div>
      ) : activeTab === "discovery" ? (
        <div className="rounded-xl border bg-card p-6"><OfficiantDiscoverySection tripId={tripId!} /></div>
      ) : activeTab === "script" ? (
        <div className="rounded-xl border bg-card p-6"><CeremonyScriptSection tripId={tripId!} /></div>
      ) : activeTab === "vow_vault" ? (
        <div className="rounded-xl border bg-card p-6"><VowVaultSection tripId={tripId!} /></div>
      ) : activeTab === "license" ? (
        <div className="rounded-xl border bg-card p-6"><MarriageLicenseSection tripId={tripId!} /></div>
      ) : activeTab === "cue_sheet" ? (
        <div className="rounded-xl border bg-card p-6"><CeremonyCueSheetSection tripId={tripId!} /></div>
      ) : activeTab === "rehearsal" ? (
        <div className="rounded-xl border bg-card p-6"><RehearsalBlockingSection tripId={tripId!} /></div>
      ) : activeTab === "script_approval" ? (
        <div className="rounded-xl border bg-card p-6"><ScriptApprovalSection tripId={tripId!} /></div>
      ) : activeTab === "cloud_files" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="rounded-xl border bg-card p-6">
          <EventFilesStorage tripId={tripId!} tripName={trip.name} />
        </div>
      ) : activeTab === "budget" && (trip.status === "booked" || trip.status === "complete") ? (
        <div className="space-y-4">
          <EventBudgetBar
            budget={trip.budget || 0}
            spent={eventBudgetTotal}
            paid={eventBudgetPaid}
            estimated={eventBudgetEstimated}
            title="Event Budget"
            onBudgetChange={async (newBudget) => {
              await supabase.from("trips").update({ budget: newBudget }).eq("id", tripId!);
              setTrip((prev) => prev ? { ...prev, budget: newBudget } : prev);
            }}
          />
          <div className="rounded-xl border bg-card p-6">
            <EventBudgetSection
              tripId={tripId!}
              onTotalsChange={(total, count, paid, estimated) => {
                setEventBudgetTotal(total);
                setEventVendorCount(count);
                setEventBudgetPaid(paid);
                setEventBudgetEstimated(estimated);
              }}
            />
            <div className="mt-4 pt-4 border-t border-border">
              <Button size="sm" variant="outline" onClick={() => setShowBudgetReport(true)} className="gap-1.5 text-xs w-full sm:w-auto">
                <TrendingUp className="w-3.5 h-3.5" /> Full Budget Report
              </Button>
            </div>
          </div>
        </div>
      ) : (
      <>

      {/* Cover Photo + Profile Photo — Facebook-style header */}
      {(trip.status === "booked" || trip.status === "complete") && isCardVisible("cover_photo") && (
      <CoverPhotoHeader
        trip={trip}
        uploadingCover={uploadingCover}
        handleCoverPhotoUpload={handleCoverPhotoUpload}
        removeCoverPhoto={removeCoverPhoto}
        handleProfilePhotoUpload={handleProfilePhotoUpload}
        removeProfilePhoto={removeProfilePhoto}
        onPositionChange={async (pos: number) => {
          await supabase.from("trips").update({ cover_photo_position: pos } as any).eq("id", tripId);
        }}
      />
      )}

      <div className="flex gap-6 items-start">
        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-6">

      {/* Trip header */}
      {isCardVisible("event_header") && (
      <div className="rounded-xl border bg-card p-4 sm:p-6">
        <div className="flex items-start justify-between flex-wrap gap-3 sm:gap-4">
          <div className="flex items-start gap-3 sm:gap-4 min-w-0">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold text-foreground truncate">{trip.name}</h1>
              {trip.destination && <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {trip.destination}</p>}
              {trip.package_type && <p className="text-xs text-primary font-medium mt-1">{trip.package_type}</p>}
              {trip.notes && <p className="text-sm text-muted-foreground mt-2 italic">{trip.notes}</p>}
              {orgFees && orgFees.management_fee_rate > 0 && (
                <div className="flex items-center gap-2 mt-3">
                  <Switch
                    checked={(trip as any).mgmt_fee_enabled ?? true}
                    onCheckedChange={async (checked) => {
                      await supabase.from("trips").update({ mgmt_fee_enabled: checked } as any).eq("id", trip.id);
                      setTrip({ ...trip, mgmt_fee_enabled: checked } as any);
                      toast.success(checked ? "Management fees enabled" : "Management fees disabled");
                    }}
                  />
                  <label className="text-xs text-muted-foreground font-sans">Charge management fee</label>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
            <EventStatusSelect value={trip.status} onChange={(val) => updateStatus(val)} />
            {/* Photographer sign-off button */}
            {isEventTabEnabled("shot_list") && trip.status === "booked" && (
              <Button size="sm" variant="outline" onClick={() => setShowSignoff(true)} className="gap-2">
                <CheckCircle2 className="w-4 h-4" /> Sign Off Event
              </Button>
            )}
            {trip.status !== "booked" && trip.status !== "complete" && (
              <Button size="sm" onClick={() => { setEditingBookingLink(null); setShowBookingLink(true); }} className="gap-2">
                <LinkIcon className="w-4 h-4" /> {bookingLinks.length > 0 ? "New Booking Link" : "Create Booking Link"}
              </Button>
            )}
            {bookingLinks.length > 0 && trip.status !== "booked" && trip.status !== "complete" && (
              <Button size="sm" variant="outline" onClick={() => {
                const link = `${window.location.origin}/book/${bookingLinks[0].token}`;
                navigator.clipboard.writeText(link);
                toast.success("Booking link copied to clipboard");
              }} className="gap-2">
                <Copy className="w-4 h-4" /> Copy Booking Link
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={openEditTrip} className="gap-2"><Pencil className="w-4 h-4" /> Edit</Button>
            <Button variant="outline" size="sm" onClick={async () => {
              if (!window.confirm("Delete this event and all associated data? This cannot be undone.")) return;
              await supabase.from("trips").delete().eq("id", trip.id);
              toast.success("Event deleted");
              navigate(`/admin/clients/${trip.client_id}`);
            }} className="gap-2 text-destructive hover:text-destructive">
              <Trash2 className="w-4 h-4" /> Delete
            </Button>
          </div>
        </div>

        {/* Date & Countdown + Contact Info Row */}
        <div className="mt-5 pt-5 border-t grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="flex items-start gap-4">
            <div className={`p-2.5 rounded-lg ${doubleBookings.length > 0 ? "bg-destructive/10" : "bg-primary/10"}`}>
              <Calendar className={`w-5 h-5 ${doubleBookings.length > 0 ? "text-destructive" : "text-primary"}`} />
            </div>
            <div className="flex-1 min-w-0">
              {trip.start_date ? (
                <>
                  <p className="text-base font-semibold text-foreground">
                    {new Date(trip.start_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                    {trip.end_date && ` — ${new Date(trip.end_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`}
                  </p>
                  {(() => {
                    const now = new Date();
                    const todayUTC = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
                    const [sy, sm, sd] = trip.start_date!.split('-').map(Number);
                    const startUTC = Date.UTC(sy, sm - 1, sd);
                    const diffDays = Math.round((startUTC - todayUTC) / (1000 * 60 * 60 * 24));
                    if (diffDays > 0) return <p className="text-sm font-semibold text-primary mt-0.5">{diffDays} day{diffDays !== 1 ? 's' : ''} away</p>;
                    if (diffDays === 0) return <p className="text-sm font-semibold text-primary mt-0.5">Event starts today!</p>;
                    const end = trip.end_date || trip.start_date!;
                    const [ey, em, ed] = end.split('-').map(Number);
                    const endUTC = Date.UTC(ey, em - 1, ed);
                    const endDiff = Math.round((endUTC - todayUTC) / (1000 * 60 * 60 * 24));
                     if (endDiff >= 0) return <p className="text-sm font-semibold text-green-600 mt-0.5">Event in progress</p>;
                     return <p className="text-sm text-muted-foreground mt-0.5">Event completed</p>;
                  })()}
                  {trip.end_date && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {Math.ceil((new Date(trip.end_date + 'T00:00:00').getTime() - new Date(trip.start_date + 'T00:00:00').getTime()) / (1000 * 60 * 60 * 24)) + 1} days / {Math.ceil((new Date(trip.end_date + 'T00:00:00').getTime() - new Date(trip.start_date + 'T00:00:00').getTime()) / (1000 * 60 * 60 * 24))} nights
                    </p>
                  )}
                  {doubleBookings.length > 0 && !doubleBookingDismissed && (
                    <div className="mt-2 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2">
                      <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0 text-xs">
                        <p className="font-semibold text-destructive">Double booking alert</p>
                        <p className="text-destructive/80 mt-0.5">
                          Overlaps with{" "}
                          {doubleBookings.slice(0, 3).map((db, i) => (
                            <span key={db.id}>
                              <Link to={`/admin/trips/${db.id}`} className="underline">{db.name}</Link>
                              {i < Math.min(doubleBookings.length, 3) - 1 ? ", " : ""}
                            </span>
                          ))}
                          {doubleBookings.length > 3 && ` +${doubleBookings.length - 3} more`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (tripId) localStorage.setItem(`db-alert-dismissed-${tripId}`, "1");
                          setDoubleBookingDismissed(true);
                        }}
                        className="text-destructive hover:opacity-70 shrink-0"
                        aria-label="Dismiss"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No dates set</p>
              )}
            </div>
          </div>

          {/* Set Budget - PlannerQuo only */}
          {effectivePresetName === "PlannerQuo" && (
            <div className="flex items-start gap-4">
              <div className="p-2.5 bg-primary/10 rounded-lg"><DollarSign className="w-5 h-5 text-primary" /></div>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">Budget</span>
                {editingBudgetInline ? (
                  <div className="flex items-center gap-2 mt-1">
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 25000"
                      value={inlineBudgetVal}
                      onChange={(e) => setInlineBudgetVal(e.target.value)}
                      className="max-w-[180px] h-8 text-sm"
                      autoFocus
                      onKeyDown={async (e) => {
                        if (e.key === "Enter") {
                          setSavingBudgetInline(true);
                          await supabase.from("trips").update({ budget: inlineBudgetVal ? parseFloat(inlineBudgetVal) : null }).eq("id", trip.id);
                          setEditingBudgetInline(false);
                          setSavingBudgetInline(false);
                          fetchData();
                          toast.success("Budget updated");
                        }
                        if (e.key === "Escape") setEditingBudgetInline(false);
                      }}
                    />
                    <Button size="sm" variant="ghost" onClick={async () => {
                      setSavingBudgetInline(true);
                      await supabase.from("trips").update({ budget: inlineBudgetVal ? parseFloat(inlineBudgetVal) : null }).eq("id", trip.id);
                      setEditingBudgetInline(false);
                      setSavingBudgetInline(false);
                      fetchData();
                      toast.success("Budget updated");
                    }} disabled={savingBudgetInline} className="h-8 px-2">
                      <Check className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingBudgetInline(false)} className="h-8 px-2">
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mt-0.5">
                    {trip.budget ? (
                      <p className="text-base font-semibold text-foreground">${trip.budget.toLocaleString('en-US', { minimumFractionDigits: 2 })}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground">No budget set</p>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => { setInlineBudgetVal(trip.budget?.toString() || ""); setEditingBudgetInline(true); }} className="h-6 px-1.5">
                      <Pencil className="w-3 h-3" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-start gap-4">
            <div className="p-2.5 bg-primary/10 rounded-lg"><User className="w-5 h-5 text-primary" /></div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold tracking-widest uppercase text-muted-foreground">Contacts</span>
                <Button size="sm" variant="ghost" onClick={async () => {
                  const { data } = await supabase.from("clients").select("id, first_name, last_name, email, phone").order("first_name").limit(10000);
                  const existingIds = new Set([trip.client_id, ...associatedContacts.map(c => c.id)]);
                  setContactSearchResults(((data as ClientInfo[]) || []).filter(c => !existingIds.has(c.id)));
                  setContactSearchFilter("");
                  setShowAddContact(true);
                }} className="gap-1 text-xs h-7 px-2"><Plus className="w-3 h-3" /> Add</Button>
              </div>
              {clientInfo && (
                <div className="mb-2">
                  <Link to={`/admin/clients/${clientInfo.id}`} className="text-sm font-semibold text-foreground hover:text-primary transition-colors">{clientInfo.first_name} {clientInfo.last_name}</Link>
                  <span className="text-[10px] font-semibold tracking-widest uppercase text-muted-foreground ml-2">Primary</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                    {clientInfo.email && <a href={`mailto:${clientInfo.email}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> {clientInfo.email}</a>}
                    {clientInfo.phone && <a href={`tel:${clientInfo.phone}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {formatPhone(clientInfo.phone)}</a>}
                  </div>
                </div>
              )}
              {associatedContacts.map((contact) => (
                <div key={contact.id} className="mb-2 group flex items-start justify-between">
                  <div>
                    <Link to={`/admin/clients/${contact.id}`} className="text-sm font-semibold text-foreground hover:text-primary transition-colors">{contact.first_name} {contact.last_name}</Link>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                      {contact.email && <a href={`mailto:${contact.email}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> {contact.email}</a>}
                      {contact.phone && <a href={`tel:${contact.phone}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {formatPhone(contact.phone)}</a>}
                    </div>
                  </div>
                  <button onClick={async () => {
                    if (!window.confirm(`Remove ${contact.first_name} ${contact.last_name} from this event?`)) return;
                    await supabase.from("trip_clients").delete().eq("trip_id", tripId!).eq("client_id", contact.id);
                    toast.success("Contact removed"); fetchData();
                  }} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-1"><X className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Add Contact Dialog */}
      <Dialog open={showAddContact} onOpenChange={setShowAddContact}>
        <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col">
          <DialogHeader><DialogTitle className="text-xl font-semibold">Add Contact to Event</DialogTitle></DialogHeader>
          <input
            type="text"
            placeholder="Search by name or email…"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 mt-2"
            onChange={(e) => {
              const q = e.target.value.toLowerCase();
              setContactSearchFilter(q);
            }}
            autoFocus
          />
          <div className="space-y-2 mt-2 max-h-[60vh] overflow-y-auto">
            {(() => {
              const filtered = contactSearchResults.filter(c => {
                if (!contactSearchFilter) return true;
                const full = `${c.first_name} ${c.last_name || ""} ${c.email || ""}`.toLowerCase();
                return full.includes(contactSearchFilter);
              });
              if (filtered.length === 0) return (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  {contactSearchResults.length === 0 ? "No other contacts available to add." : "No contacts match your search."}
                </p>
              );
              return filtered.map((c) => (
                <button key={c.id} onClick={async () => {
                  await supabase.from("trip_clients").insert({ trip_id: tripId!, client_id: c.id });
                  supabase.functions.invoke("invite-contact", { body: { client_id: c.id, trip_id: tripId, trip_name: trip?.name || "" } })
                    .then(({ data, error }) => { if (error) console.error("Invite failed:", error); else if (data?.invited) toast.success(`Registration invite sent to ${c.email}`); else if (data?.already_registered) toast.success(`${c.first_name} notified by email`); })
                    .catch(e => console.error("Invite failed:", e));
                  toast.success(`${c.first_name} ${c.last_name || ""} added`);
                  setShowAddContact(false); fetchData();
                }} className="w-full text-left p-3 rounded-lg border hover:border-primary/40 transition-all">
                  <span className="text-sm font-semibold text-foreground">{c.first_name} {c.last_name}</span>
                  {c.email && <span className="text-xs text-muted-foreground ml-2">{c.email}</span>}
                </button>
              ));
            })()}
          </div>
        </DialogContent>
      </Dialog>





      {/* Event Budget now lives in CoverPhotoHeader bar */}


      {/* Custom Fields */}
      <CustomFieldsCard entityType="event" entityId={tripId} entityClassification={trip?.event_type_id || undefined} />

      {/* Event Budget moved to its own "Budget" tab */}

      {/* Add-on Charge Dialog */}
      <Dialog open={showAddonDialog} onOpenChange={setShowAddonDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Add Services & Charge Card</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">Select add-ons to charge to the client's card on file.</p>
          </DialogHeader>
          <div className="space-y-3 mt-2">
            {ADMIN_ADDONS.map((addon) => {
              const isSelected = addon.id in selectedAddons;
              const qty = selectedAddons[addon.id] || 1;
              return (
                <div key={addon.id}>
                  <button type="button" onClick={() => toggleAddonSelection(addon.id)} className={`w-full text-left p-4 rounded-lg border-2 transition-all ${isSelected ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{addon.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-primary">${addon.price} CAD{addon.hasQty ? addon.unit : ""}</span>
                        {isSelected && <Check className="w-4 h-4 text-primary" />}
                      </div>
                    </div>
                  </button>
                  {isSelected && addon.hasQty && (
                    <div className="mt-2 ml-4 flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Quantity:</span>
                      <Input type="number" min={1} value={qty} onChange={(e) => setSelectedAddons(prev => ({ ...prev, [addon.id]: parseInt(e.target.value) || 1 }))} className="w-20 h-8 text-sm" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {Object.keys(selectedAddons).length > 0 && (
            <div className="mt-4 pt-4 border-t">
              <div className="flex justify-between text-sm font-semibold mb-3">
                <span>Total</span><span className="text-primary">${addonTotal.toFixed(2)} CAD</span>
              </div>
              <Button onClick={handleChargeAddons} disabled={chargingAddon} className="w-full gap-2">
                {chargingAddon ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                {chargingAddon ? "Charging…" : `Charge $${addonTotal.toFixed(2)} to Card`}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>



      {/* Bottom grid: 2-column layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Agreements Section */}
        {isCardVisible("agreements") && (
        <div className="rounded-xl border bg-card p-6">
          <TripAgreementsSection tripId={tripId!} />
        </div>
        )}

        {/* Forms */}
        {isCardVisible("forms") && (
        <div className="rounded-xl border bg-card p-6">
          <TripFormsSection tripId={tripId!} />
        </div>
        )}

        {/* Event Files — hidden when a cloud storage provider (Google Drive/Dropbox) is connected */}
        {(trip.status === "booked" || trip.status === "complete") && isCardVisible("event_files") && !hasStorageConnection && (
        <div className="rounded-xl border bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10"><Paperclip className="w-5 h-5 text-primary" /></span> Event Files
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
                  <div key={f.id} className="bg-muted/30 rounded-lg p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-5 h-5 text-primary shrink-0" />
                      <div className="min-w-0">
                        <a href={urlData.publicUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-foreground hover:text-primary truncate block">{f.file_name}</a>
                        <p className="text-[10px] text-muted-foreground">
                          {f.file_size ? `${(f.file_size / 1024).toFixed(1)} KB • ` : ""}
                          {new Date(f.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a href={urlData.publicUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary transition-colors"><Download className="w-4 h-4" /></a>
                      <button onClick={() => deleteTripFile(f.id, f.file_path)} className="text-muted-foreground hover:text-destructive transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )}

        {/* Management Fee — hidden if org has no fee rate configured */}
        {isCardVisible("management_fee") && (trip as any).mgmt_fee_enabled !== false && mgmtFeeData && orgFees && orgFees.management_fee_rate > 0 && (
          <div className="rounded-xl border bg-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10"><Percent className="w-4 h-4 text-primary" /></span> Management Fee
              </h2>
              <span className="text-lg font-semibold text-primary">${mgmtFeeData.totalFee.toFixed(2)} CAD</span>
            </div>
            <div className="space-y-1.5 mb-4">
              {mgmtFeeData.items.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground truncate mr-4">{item.title} <span className="text-xs">({item.category})</span></span>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-muted-foreground">${item.cost.toFixed(2)}</span>
                    <span className="font-medium text-foreground">${item.fee.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-2 flex-wrap">
              {mgmtFeeExists ? (
                <p className="text-xs text-muted-foreground italic">✓ Management fee invoice already created — see Payments section.</p>
              ) : (
                <>
                  {cardInfo?.has_card && (
                    <Button size="sm" onClick={() => handleChargeMarkup(mgmtFeeData.items.map(i => i.id))} disabled={chargingMarkup} className="gap-2">
                      {chargingMarkup ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                      Bill Card on File — ${mgmtFeeData.totalFee.toFixed(2)}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={async () => { await createManagementFeePayment(); fetchMgmtFeeData(); }} className="gap-2">
                    <FileText className="w-4 h-4" /> Create Invoice
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Communications — unified timeline of notes/emails/calls across all linked contacts */}
      {isCardVisible("communications") && (
        <VendorUnifiedTimeline
          title="Communications"
          enableAddNote
          primaryContactId={clientInfo?.id}
          contactIds={[
            ...(clientInfo ? [clientInfo.id] : []),
            ...associatedContacts.map(c => c.id),
          ]}
          contactNameMap={{
            ...(clientInfo ? { [clientInfo.id]: `${clientInfo.first_name} ${clientInfo.last_name}`.trim() } : {}),
            ...Object.fromEntries(associatedContacts.map(c => [c.id, `${c.first_name} ${c.last_name}`.trim()])),
          }}
        />
      )}

      {/* Booking Link History — hidden when booked or complete */}
      {bookingLinks.length > 0 && trip.status !== "booked" && trip.status !== "complete" && (
        <div className="rounded-xl border bg-card p-6">
          <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <LinkIcon className="w-4 h-4 text-primary" /> Booking Link History
          </h3>
          <div className="space-y-2">
            {bookingLinks.map((bl: any) => (
              <div key={bl.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-muted-foreground truncate">{window.location.origin}/book/{bl.token}</p>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-muted-foreground">Created {new Date(bl.created_at).toLocaleDateString()}</span>
                    {bl.viewed_at && <span className="text-primary">Viewed {new Date(bl.viewed_at).toLocaleDateString()}</span>}
                    {bl.completed_at && <span className="text-green-600">Completed {new Date(bl.completed_at).toLocaleDateString()}</span>}
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${bl.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-muted text-muted-foreground'}`}>
                      {bl.status}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0 ml-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/book/${bl.token}`);
                      toast.success("Link copied");
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  {bl.status === "active" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => { setEditingBookingLink(bl); setShowBookingLink(true); }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={async () => {
                      if (!window.confirm("Delete this booking link?")) return;
                      await (supabase.from("booking_links" as any) as any).delete().eq("id", bl.id);
                      toast.success("Booking link deleted");
                      fetchData();
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

        </div>{/* end main content */}

        {/* Sticky Sidebar */}
        <div className="w-64 shrink-0 hidden lg:block sticky top-0 self-start space-y-4">
          <div className="rounded-xl border bg-card p-4 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Event Stats</p>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Companies</span>
                <span className="text-sm font-semibold text-foreground">{eventVendorCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Files</span>
                <span className="text-sm font-semibold text-foreground">{tripFiles.length}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Contacts</span>
                <span className="text-sm font-semibold text-foreground">{1 + associatedContacts.length}</span>
              </div>
              {cardInfo?.has_card && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Card on File</span>
                  <span className="text-xs font-medium text-foreground">{cardInfo.brand} •••• {cardInfo.last4}</span>
                </div>
              )}
            </div>
          </div>

          {trip.status && (
            <div className="rounded-xl border bg-card p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status</p>
              <span className="text-sm font-semibold text-foreground capitalize">{trip.status}</span>
            </div>
          )}

          {trip.package_type && (
            <div className="rounded-xl border bg-card p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Package</p>
              <span className="text-sm font-semibold text-foreground">{trip.package_type}</span>
            </div>
          )}
        </div>
      </div>{/* end flex layout */}
      </>
      )}

      {/* Edit Trip Dialog */}
      <Dialog open={showEditTrip} onOpenChange={setShowEditTrip}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-semibold">Edit Event Details</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveTrip} className="space-y-4 pb-20">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Contact</label>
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
            <Input placeholder="Event name" required value={tripForm.name} onChange={(e) => setTripForm({ ...tripForm, name: e.target.value })} />
            <Input placeholder="Destination" value={tripForm.destination} onChange={(e) => setTripForm({ ...tripForm, destination: e.target.value })} />

            {/* One Day / Multi Day Toggle */}
            <div>
              <label className="text-xs text-muted-foreground mb-2 block">Event Duration</label>
              <div className="flex rounded-md border overflow-hidden">
                <button
                  type="button"
                  onClick={() => { setIsMultiDay(false); setTripForm(f => ({ ...f, end_date: f.start_date })); }}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${!isMultiDay ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                >
                  One Day
                </button>
                <button
                  type="button"
                  onClick={() => setIsMultiDay(true)}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${isMultiDay ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted"}`}
                >
                  Multi-Day
                </button>
              </div>
            </div>

            <div className={isMultiDay ? "grid grid-cols-2 gap-3" : ""}>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">{isMultiDay ? "Start Date" : "Event Date"}</label>
                <Input type="date" value={tripForm.start_date} max={isMultiDay ? (tripForm.end_date || undefined) : undefined} onChange={(e) => setTripForm({ ...tripForm, start_date: e.target.value, ...(!isMultiDay ? { end_date: e.target.value } : {}) })} />
              </div>
              {isMultiDay && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">End Date</label>
                  <Input type="date" value={tripForm.end_date} min={tripForm.start_date || undefined} onChange={(e) => setTripForm({ ...tripForm, end_date: e.target.value })} />
                </div>
              )}
            </div>
            {eventTypes.length > 0 && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Event Type</label>
                <select
                  value={tripForm.event_type_id}
                  onChange={(e) => setTripForm({ ...tripForm, event_type_id: e.target.value })}
                  className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background"
                >
                  <option value="">No type</option>
                  {eventTypes.map((et) => (
                    <option key={et.id} value={et.id}>{et.name}</option>
                  ))}
                </select>
              </div>
            )}
            <Textarea placeholder="Notes" value={tripForm.notes} onChange={(e) => setTripForm({ ...tripForm, notes: e.target.value })} rows={3} />
            {effectivePresetName === "PlannerQuo" && (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Budget (CAD) — for reference only</label>
                <Input type="number" step="0.01" placeholder="e.g. 5000" value={tripForm.budget} onChange={(e) => setTripForm({ ...tripForm, budget: e.target.value })} />
              </div>
            )}
            <div className="sticky bottom-0 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 px-4 sm:px-6 py-3 bg-background/95 backdrop-blur-sm border-t border-border">
              <Button type="submit" disabled={saving} className="w-full">
                {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Event
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Booking Link Dialog */}
      <CreateBookingLinkDialog
        open={showBookingLink}
        onOpenChange={(v) => { setShowBookingLink(v); if (!v) setEditingBookingLink(null); }}
        tripId={tripId!}
        tripName={trip.name}
        clientEmail={clientInfo?.email || null}
        onCreated={fetchData}
        editingLink={editingBookingLink}
      />

      <EventBudgetReport
        open={showBudgetReport}
        onOpenChange={setShowBudgetReport}
        tripId={tripId!}
        tripName={trip.name}
        budget={trip.budget || 0}
        associatedContacts={[
          ...(clientInfo ? [{ id: clientInfo.id, first_name: clientInfo.first_name, last_name: clientInfo.last_name }] : []),
          ...associatedContacts.map(c => ({ id: c.id, first_name: c.first_name, last_name: c.last_name })),
        ]}
        eventVendors={tripVendorOptions}
      />

    </div>
  );
};

export default AdminTripDetail;

