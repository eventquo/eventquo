import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Plus, Clock, MapPin, Trash2, Pencil, ChevronDown, ChevronUp, User, UserPlus, X, StickyNote, PlusCircle, Save, FolderOpen, Timer, CheckSquare, Paperclip, FileText, Download, GripVertical, List, Layers, Upload, Tag, DollarSign, Hash, Loader2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import CreateItineraryDialog from "./CreateItineraryDialog";
import RichTextEditor from "./RichTextEditor";
import ItineraryLabelPicker from "./ItineraryLabelPicker";
import EventCommentsPopover from "./EventCommentsPopover";
import EventRemindersDialog from "./EventRemindersDialog";
import { Sparkles, Eye, EyeOff, Bell, Lock, Unlock } from "lucide-react";

const STATUS_OPTIONS = [
  { value: "drafting", label: "Drafting", color: "#94a3b8", bg: "rgba(148,163,184,0.15)" },
  { value: "pending", label: "Pending", color: "#d97706", bg: "rgba(217,119,6,0.15)" },
  { value: "confirmed", label: "Confirmed", color: "#16a34a", bg: "rgba(22,163,74,0.15)" },
];
const statusMeta = (s?: string | null) => STATUS_OPTIONS.find(o => o.value === (s || "drafting")) || STATUS_OPTIONS[0];

// Format a "HH:MM" or "HH:MM:SS" 24h time string as 12-hour AM/PM (e.g. "9:30 AM")
const fmt12 = (t?: string | null): string => {
  if (!t) return "";
  const [hStr, mStr] = t.slice(0, 5).split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return t;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
};

const fmtDateLong = (d?: string | null): string => {
  if (!d) return "No date";
  const [y, mo, da] = d.split("-").map(Number);
  if (!y || !mo || !da) return d;
  const date = new Date(y, mo - 1, da);
  return date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
};

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  vendor_type: string;
}

interface ItineraryBlock {
  id: string;
  trip_id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  item_date: string | null;
  location_vendor_id: string | null;
  location_name: string | null;
  sort_order: number;
}

interface BlockEvent {
  id: string;
  block_id: string;
  vendor_id: string | null;
  title: string;
  description: string | null;
  start_time: string | null;
  end_time: string | null;
  sort_order: number;
  cost: number | null;
  notes: string | null;
  confirmation_number: string | null;
  file_url: string | null;
  file_name: string | null;
  location_name: string | null;
  item_date: string | null;
  status?: string | null;
  client_visible?: boolean | null;
  client_editable?: boolean | null;
  internal_notes?: string | null;
}

interface EventTagRow {
  id: string;
  name: string;
  color: string;
  group_id?: string | null;
}

interface LabelGroupRow {
  id: string;
  name: string;
  color: string;
}

interface EventTagAssignment {
  block_event_id: string;
  tag_id: string;
  label_id: string | null;
}

interface EventVendorAssignment {
  id: string;
  block_event_id: string;
  vendor_id: string;
}

interface TripVendorRecord {
  id: string;
  vendor_id: string;
  cost: number | null;
  confirmation_number: string | null;
}

interface Props {
  tripId: string;
  tripName?: string;
  tripStartDate: string | null;
  tripEndDate: string | null;
  tripVendors?: TripVendorRecord[];
}

interface StaffUser {
  user_id: string;
  email: string;
  name: string | null;
}

interface StaffAssignment {
  id: string;
  block_id: string;
  user_id: string;
  note: string | null;
}

const StaffNoteEditor = ({ assignmentId, staffName, initialNote, open, onOpenChange, onSave }: { assignmentId: string; staffName: string; initialNote: string; open: boolean; onOpenChange: (o: boolean) => void; onSave: (id: string, note: string) => void }) => {
  const [note, setNote] = useState(initialNote);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Staff Instructions — {staffName}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add instructions for this staff member…" className="text-sm min-h-[120px]" />
          <Button className="w-full" onClick={() => { onSave(assignmentId, note); onOpenChange(false); }}>Save Instructions</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const SortableEventRow = ({ id, children }: { id: string; children: React.ReactNode }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative" as const,
    zIndex: isDragging ? 50 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style} className="flex items-start gap-0">
      <button {...attributes} {...listeners} className="shrink-0 mt-2.5 p-1 cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground touch-none">
        <GripVertical className="w-3.5 h-3.5" />
      </button>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
};

const ItineraryBlocksSection = ({ tripId, tripName, tripStartDate, tripEndDate, tripVendors = [] }: Props) => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [blocks, setBlocks] = useState<ItineraryBlock[]>([]);
  const [events, setEvents] = useState<Record<string, BlockEvent[]>>({});
  const [eventVendors, setEventVendors] = useState<Record<string, string[]>>({});
  const [eventTags, setEventTags] = useState<Record<string, string[]>>({});
  const [allTags, setAllTags] = useState<EventTagRow[]>([]);
  const [labelGroups, setLabelGroups] = useState<LabelGroupRow[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [tripVendorRecords, setTripVendorRecords] = useState<TripVendorRecord[]>(tripVendors);
  const [loading, setLoading] = useState(true);
  const [staffUsers, setStaffUsers] = useState<StaffUser[]>([]);
  const [staffAssignments, setStaffAssignments] = useState<StaffAssignment[]>([]);
  const [noteDialogId, setNoteDialogId] = useState<string | null>(null);

  // Block form
  const [showBlockForm, setShowBlockForm] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ItineraryBlock | null>(null);
  const [blockForm, setBlockForm] = useState({ title: "", start_time: "", end_time: "", item_date: "", location_vendor_id: "", location_name: "" });
  const [creatingLocationVendor, setCreatingLocationVendor] = useState(false);
  const [newLocationVendor, setNewLocationVendor] = useState({ name: "", category: "" });
  const [savingNewVendor, setSavingNewVendor] = useState(false);

  // Event form
  const [showEventForm, setShowEventForm] = useState<string | null>(null); // block_id
  const [editingEvent, setEditingEvent] = useState<BlockEvent | null>(null);
  const [eventForm, setEventForm] = useState({ title: "", start_time: "", end_time: "", vendor_ids: [] as string[], description: "", location_name: "", item_date: "", cost: "", notes: "", confirmation_number: "", tag_ids: [] as string[], status: "drafting", client_visible: true, client_editable: true });
  const [creatingServiceVendor, setCreatingServiceVendor] = useState(false);
  const [newServiceVendor, setNewServiceVendor] = useState({ name: "", category: "" });

  const [saving, setSaving] = useState(false);
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<"blocks" | "flat">(() => {
    try { return (localStorage.getItem(`itinerary-view-${tripId}`) as "blocks" | "flat") || "blocks"; } catch { return "blocks"; }
  });
  const [showSwitchToBlocksDialog, setShowSwitchToBlocksDialog] = useState(false);
  const [switchBlockName, setSwitchBlockName] = useState("");
  const [switching, setSwitching] = useState(false);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditEventId, setInlineEditEventId] = useState<string | null>(null);
  const [inlineForm, setInlineForm] = useState({ title: "", start_time: "", end_time: "", description: "" });
  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#6366f1");

  // Templates
  const [showTemplateDialog, setShowTemplateDialog] = useState(false);
  const [templates, setTemplates] = useState<any[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [templateDesc, setTemplateDesc] = useState("");
  const [showCreateItinerary, setShowCreateItinerary] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);

  // CSV Import
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvStep, setCsvStep] = useState<"upload" | "map" | "review-tags" | "importing" | "done">("upload");
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<string[][]>([]);
  const [csvMappings, setCsvMappings] = useState<Record<string, string>>({});
  const [csvImportCount, setCsvImportCount] = useState(0);
  const csvFileRef = useRef<HTMLInputElement>(null);
  const [csvPasteText, setCsvPasteText] = useState("");
  const [csvUnknownTags, setCsvUnknownTags] = useState<Array<{ original: string; name: string; group_id: string | null; new_group_name: string; color: string }>>([]);

  // Bulk time-shift / bulk edit
  const [showBulkShift, setShowBulkShift] = useState(false);
  const [bulkEditMode, setBulkEditMode] = useState(false);
  const [selectedEvents, setSelectedEvents] = useState<Set<string>>(new Set());
  const [selectedBlocks, setSelectedBlocks] = useState<Set<string>>(new Set());
  const [bulkLabelOpen, setBulkLabelOpen] = useState(false);
  const [bulkLabelSearch, setBulkLabelSearch] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [shiftMinutes, setShiftMinutes] = useState(0);
  const [shiftDirection, setShiftDirection] = useState<"forward" | "backward">("forward");

  // Cascade shift after editing one event
  const [cascadePrompt, setCascadePrompt] = useState<{ deltaMin: number; blockId: string; eventId: string; title: string } | null>(null);

  // Reminders dialog
  const [remindersFor, setRemindersFor] = useState<{ eventId: string; blockId: string; title: string } | null>(null);

  // Vendor-specific PDF
  const [showVendorPdf, setShowVendorPdf] = useState(false);
  const [pdfVendorId, setPdfVendorId] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // PDF download options
  const [showPdfOptions, setShowPdfOptions] = useState(false);
  const [pdfIncludeItinerary, setPdfIncludeItinerary] = useState(true);
  const [pdfIncludeVendorList, setPdfIncludeVendorList] = useState(false);
  const [pdfAttachmentMode, setPdfAttachmentMode] = useState<"link" | "image">("link");
  const [pdfAudience, setPdfAudience] = useState<"admin" | "vendor" | "client">("admin");
  const [pdfHideInternalNotes, setPdfHideInternalNotes] = useState(true);
  const [pdfDesignId, setPdfDesignId] = useState<string>("");
  const [pdfFilterVendorId, setPdfFilterVendorId] = useState<string>("all");
  const [pdfDesigns, setPdfDesigns] = useState<Array<{ id: string; name: string; is_default: boolean }>>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("itinerary_designs")
        .select("id,name,is_default")
        .order("is_default", { ascending: false })
        .order("updated_at", { ascending: false });
      const list = (data ?? []) as Array<{ id: string; name: string; is_default: boolean }>;
      setPdfDesigns(list);
      const def = list.find(d => d.is_default);
      if (def) setPdfDesignId(def.id);
    })();
  }, []);

  // File attachments
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // DnD sensors
  const pointerSensor = useSensor(PointerSensor, { activationConstraint: { distance: 5 } });
  const touchSensorInst = useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } });
  const sensors = useSensors(pointerSensor, touchSensorInst);

  const handleEventDragEnd = useCallback(async (blockId: string, event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const blockEvts = events[blockId] || [];
    const oldIndex = blockEvts.findIndex(e => e.id === active.id);
    const newIndex = blockEvts.findIndex(e => e.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    // Reorder locally
    const reordered = [...blockEvts];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    // Update sort_order in DB
    const updates = reordered.map((ev, i) => (supabase.from("block_events" as any) as any).update({ sort_order: i }).eq("id", ev.id));
    await Promise.all(updates);

    // Update local state immediately
    setEvents(prev => ({ ...prev, [blockId]: reordered.map((ev, i) => ({ ...ev, sort_order: i })) }));
    toast.success("Reordered");
  }, [events]);

  const isSingleDay = tripStartDate && (!tripEndDate || tripStartDate === tripEndDate);
  const isMultiDay = tripStartDate && tripEndDate && tripStartDate !== tripEndDate;

  const locationVendors = vendors.filter(v => v.vendor_type === "location" || (v.category && v.category.toLowerCase() === "venue"));
  const serviceVendors = vendors.filter(v => v.vendor_type === "service" && !(v.category && v.category.toLowerCase() === "venue"));
  const allVendors = vendors;

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: b }, { data: v }, { data: tgs }, { data: lg }, { data: tv }] = await Promise.all([
      supabase.from("itinerary_blocks" as any).select("*").eq("trip_id", tripId).order("start_time"),
      supabase.from("vendors").select("id, name, category, vendor_type").eq("org_id", orgId).order("name"),
      (supabase.from("itinerary_labels" as any) as any).select("id, name, color, group_id").eq("org_id", orgId).order("name"),
      (supabase.from("itinerary_label_groups" as any) as any).select("id, name, color").eq("org_id", orgId).order("sort_order").order("name"),
      (supabase.from("trip_vendors" as any) as any)
        .select("id, vendor_id, cost, confirmation_number")
        .eq("trip_id", tripId),
    ]);
    const blockData = (b as unknown as ItineraryBlock[]) || [];
    setBlocks(blockData);
    setVendors((v as unknown as Vendor[]) || []);
    setAllTags((tgs as EventTagRow[]) || []);
    setLabelGroups((lg as LabelGroupRow[]) || []);
    setTripVendorRecords((tv as TripVendorRecord[]) || tripVendors || []);

    // Fetch events for all blocks
    if (blockData.length > 0) {
      const blockIds = blockData.map(bl => bl.id);
      const [{ data: ev }, { data: sa }] = await Promise.all([
        supabase.from("block_events" as any).select("*").in("block_id", blockIds).order("start_time") as any,
        supabase.from("staff_assignments" as any).select("id, block_id, user_id, note").in("block_id", blockIds) as any,
      ]);
      const evList = (ev as BlockEvent[]) || [];
      const evMap: Record<string, BlockEvent[]> = {};
      evList.forEach(e => {
        if (!evMap[e.block_id]) evMap[e.block_id] = [];
        evMap[e.block_id].push(e);
      });
      setEvents(evMap);
      setStaffAssignments((sa as StaffAssignment[]) || []);

      // Fetch vendor assignments from junction table
      const eventIds = evList.map(e => e.id);
      if (eventIds.length > 0) {
        const [{ data: bev }, { data: betags }] = await Promise.all([
          (supabase.from("block_event_vendors" as any) as any)
            .select("id, block_event_id, vendor_id")
            .in("block_event_id", eventIds),
          (supabase.from("block_event_tags" as any) as any)
            .select("block_event_id, tag_id, label_id")
            .in("block_event_id", eventIds),
        ]);
        const evVendorMap: Record<string, string[]> = {};
        ((bev as EventVendorAssignment[]) || []).forEach(r => {
          if (!evVendorMap[r.block_event_id]) evVendorMap[r.block_event_id] = [];
          evVendorMap[r.block_event_id].push(r.vendor_id);
        });
        setEventVendors(evVendorMap);
        const evTagMap: Record<string, string[]> = {};
        ((betags as EventTagAssignment[]) || []).forEach(r => {
          const labelRef = r.label_id || r.tag_id;
          if (!evTagMap[r.block_event_id]) evTagMap[r.block_event_id] = [];
          evTagMap[r.block_event_id].push(labelRef);
        });
        setEventTags(evTagMap);
      } else {
        setEventVendors({});
        setEventTags({});
      }
    } else {
      setEvents({});
      setEventVendors({});
      setEventTags({});
      setStaffAssignments([]);
    }

    // Fetch staff users in org
    const { data: orgData } = await supabase.rpc("get_user_org_id");
    if (orgData) {
      const { data: staffRoles } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("org_id", orgData)
        .eq("role", "staff" as any);
      if (staffRoles && staffRoles.length > 0) {
        const userIds = staffRoles.map(r => r.user_id);
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, email, full_name, first_name, last_name")
          .in("id", userIds);
        setStaffUsers((profiles || []).map(p => ({
          user_id: p.id,
          email: p.email || "",
          name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || null,
        })));
      } else {
        setStaffUsers([]);
      }
    }

    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [tripId]);

  // Block CRUD
  const resetBlockForm = () => {
    setBlockForm({ title: "", start_time: "", end_time: "", item_date: "", location_vendor_id: "", location_name: "" });
    setCreatingLocationVendor(false);
    setNewLocationVendor({ name: "", category: "" });
  };

  const createAndSelectLocationVendor = async () => {
    if (!newLocationVendor.name.trim()) { toast.error("Company name is required"); return; }
    setSavingNewVendor(true);
    const { data, error } = await supabase.from("vendors").insert({
      name: newLocationVendor.name.trim(),
      category: newLocationVendor.category.trim() || null,
      vendor_type: "location" as any,
      org_id: orgId,
    } as any).select("id, name, category, vendor_type").single();
    setSavingNewVendor(false);
    if (error || !data) { toast.error("Failed to create company"); return; }
    const created = data as unknown as Vendor;
    setVendors(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    setBlockForm(prev => ({ ...prev, location_vendor_id: created.id, location_name: created.name }));
    setCreatingLocationVendor(false);
    setNewLocationVendor({ name: "", category: "" });
    toast.success(`"${created.name}" created`);
  };

  const createAndSelectServiceVendor = async () => {
    if (!newServiceVendor.name.trim()) { toast.error("Company name is required"); return; }
    setSavingNewVendor(true);
    const { data, error } = await supabase.from("vendors").insert({
      name: newServiceVendor.name.trim(),
      category: newServiceVendor.category.trim() || null,
      vendor_type: "service" as any,
      org_id: orgId,
    } as any).select("id, name, category, vendor_type").single();
    setSavingNewVendor(false);
    if (error || !data) { toast.error("Failed to create company"); return; }
    const created = data as unknown as Vendor;
    setVendors(prev => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
    setEventForm(prev => ({ ...prev, vendor_ids: [...prev.vendor_ids, created.id], title: prev.title || created.name }));
    setCreatingServiceVendor(false);
    setNewServiceVendor({ name: "", category: "" });
    toast.success(`"${created.name}" created`);
  };

  const openAddBlock = () => {
    resetBlockForm();
    setEditingBlock(null);
    setShowBlockForm(true);
  };

  const openEditBlock = (block: ItineraryBlock) => {
    setEditingBlock(block);
    setBlockForm({
      title: block.title,
      start_time: block.start_time?.slice(0, 5) || "",
      end_time: block.end_time?.slice(0, 5) || "",
      item_date: block.item_date || "",
      location_vendor_id: block.location_vendor_id || "",
      location_name: block.location_name || "",
    });
    setShowBlockForm(true);
  };

  const saveBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      title: blockForm.title.trim(),
      start_time: blockForm.start_time || null,
      end_time: blockForm.end_time || null,
      item_date: blockForm.item_date || (isSingleDay ? tripStartDate : null),
      location_vendor_id: blockForm.location_vendor_id || null,
      location_name: blockForm.location_name.trim() || (blockForm.location_vendor_id ? vendors.find(v => v.id === blockForm.location_vendor_id)?.name || null : null),
    };

    if (editingBlock) {
      await (supabase.from("itinerary_blocks" as any) as any).update(payload).eq("id", editingBlock.id);
      toast.success("Block updated");
    } else {
      await (supabase.from("itinerary_blocks" as any) as any).insert({ ...payload, trip_id: tripId, sort_order: blocks.length });
      toast.success("Block added");
    }
    setSaving(false);
    setShowBlockForm(false);
    resetBlockForm();
    setEditingBlock(null);
    fetchAll();
  };

  const deleteBlock = async (id: string) => {
    if (!window.confirm("Delete this time block and all its events?")) return;
    await (supabase.from("itinerary_blocks" as any) as any).delete().eq("id", id);
    toast.success("Block deleted");
    fetchAll();
  };

  // Event CRUD
  const toggleEventLock = async (ev: BlockEvent) => {
    const newLocked = ev.client_editable === false ? true : false; // newLocked=true means now locked
    const newEditable = !newLocked;
    await (supabase.from("block_events" as any) as any).update({ client_editable: newEditable }).eq("id", ev.id);
    setEvents(prev => {
      const next = { ...prev };
      if (next[ev.block_id]) {
        next[ev.block_id] = next[ev.block_id].map(e => e.id === ev.id ? { ...e, client_editable: newEditable } : e);
      }
      return next;
    });
    toast.success(newLocked ? "Event locked" : "Event unlocked");
  };

  const resetEventForm = () => {
    setEventForm({ title: "", start_time: "", end_time: "", vendor_ids: [], description: "", location_name: "", item_date: "", cost: "", notes: "", confirmation_number: "", tag_ids: [], status: "drafting", client_visible: true, client_editable: true });
    setCreatingServiceVendor(false);
    setNewServiceVendor({ name: "", category: "" });
  };

  const openAddEvent = (blockId: string) => {
    resetEventForm();
    setEditingEvent(null);
    setShowEventForm(blockId);
  };

  const openEditEvent = (ev: BlockEvent) => {
    setEditingEvent(ev);
    setEventForm({
      title: ev.title,
      start_time: ev.start_time?.slice(0, 5) || "",
      end_time: ev.end_time?.slice(0, 5) || "",
      vendor_ids: eventVendors[ev.id] || [],
      description: ev.description || "",
      location_name: ev.location_name || "",
      item_date: ev.item_date || "",
      cost: ev.cost != null ? String(ev.cost) : "",
      notes: ev.notes || "",
      confirmation_number: ev.confirmation_number || "",
      tag_ids: eventTags[ev.id] || [],
      status: ev.status || "drafting",
      client_visible: ev.client_visible !== false,
      client_editable: ev.client_editable !== false,
    });
    setInlineEditEventId(ev.id);
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const blockId = showEventForm || (editingEvent ? editingEvent.block_id : null);
    if (!blockId) return;
    setSaving(true);
    const payload = {
      title: eventForm.title.trim(),
      start_time: eventForm.start_time || null,
      end_time: eventForm.end_time || null,
      vendor_id: eventForm.vendor_ids[0] || null,
      description: eventForm.description.trim() || null,
      location_name: eventForm.location_name.trim() || null,
      item_date: eventForm.item_date || null,
      cost: eventForm.cost ? parseFloat(eventForm.cost) : null,
      notes: eventForm.notes.trim() || null,
      confirmation_number: eventForm.confirmation_number.trim() || null,
      status: eventForm.status || "drafting",
      client_visible: eventForm.client_visible !== false,
      client_editable: eventForm.client_editable !== false,
    };

    let eventId: string;
    let timeDeltaMinutes = 0;
    let editedBlockId = blockId;
    if (editingEvent) {
      // Calculate time delta for cascade prompt
      const oldStart = editingEvent.start_time?.slice(0, 5) || "";
      const newStart = eventForm.start_time || "";
      if (oldStart && newStart && oldStart !== newStart) {
        const [oh, om] = oldStart.split(":").map(Number);
        const [nh, nm] = newStart.split(":").map(Number);
        timeDeltaMinutes = (nh * 60 + nm) - (oh * 60 + om);
      }

      await (supabase.from("block_events" as any) as any).update(payload).eq("id", editingEvent.id);
      eventId = editingEvent.id;
      editedBlockId = editingEvent.block_id;
      // Clear old vendor assignments & tag assignments
      await Promise.all([
        (supabase.from("block_event_vendors" as any) as any).delete().eq("block_event_id", eventId),
        (supabase.from("block_event_tags" as any) as any).delete().eq("block_event_id", eventId),
      ]);
      toast.success("Event updated");
    } else {
      const blockEvents = events[blockId] || [];
      const { data: newEv } = await (supabase.from("block_events" as any) as any)
        .insert({ ...payload, block_id: blockId, sort_order: blockEvents.length })
        .select("id")
        .single();
      eventId = newEv?.id;
      toast.success("Event added");
    }
    // Insert vendor assignments & tag assignments (using label_id)
    const promises: Promise<any>[] = [];
    if (eventId && eventForm.vendor_ids.length > 0) {
      const inserts = eventForm.vendor_ids.map(vid => ({ block_event_id: eventId, vendor_id: vid }));
      promises.push((supabase.from("block_event_vendors" as any) as any).insert(inserts));
    }
    if (eventId && eventForm.tag_ids.length > 0) {
      const tagInserts = eventForm.tag_ids.map(tid => ({ block_event_id: eventId, label_id: tid }));
      promises.push((supabase.from("block_event_tags" as any) as any).insert(tagInserts));
    }
    await Promise.all(promises);

    // Cascade shift: if time changed, offer multiple shift modes
    if (editingEvent && timeDeltaMinutes !== 0) {
      setCascadePrompt({ deltaMin: timeDeltaMinutes, blockId: editedBlockId, eventId: editingEvent.id, title: editingEvent.title });
    }

    // Log activity
    if (orgId && eventId) {
      (supabase.from("itinerary_activity" as any) as any).insert({
        org_id: orgId, trip_id: tripId, block_event_id: eventId, block_id: editedBlockId,
        user_id: user?.id, actor_role: "admin",
        action: editingEvent ? "event_updated" : "event_created",
        payload: { title: payload.title, status: payload.status }, ms_spent: 0,
      });
    }

    setSaving(false);
    setShowEventForm(null);
    setInlineEditEventId(null);
    resetEventForm();
    setEditingEvent(null);
    fetchAll();
  };
  const refreshLabels = async () => {
    const [{ data: tgs }, { data: lg }] = await Promise.all([
      (supabase.from("itinerary_labels" as any) as any).select("id, name, color, group_id").eq("org_id", orgId).order("name"),
      (supabase.from("itinerary_label_groups" as any) as any).select("id, name, color").eq("org_id", orgId).order("sort_order").order("name"),
    ]);
    setAllTags((tgs as EventTagRow[]) || []);
    setLabelGroups((lg as LabelGroupRow[]) || []);
  };

  const deleteEvent = async (id: string) => {
    await (supabase.from("block_events" as any) as any).delete().eq("id", id);
    toast.success("Event deleted");
    fetchAll();
  };

  // ============== Auto-save while inline-editing an event ==============
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSaveBaselineRef = useRef<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved">("idle");

  useEffect(() => {
    if (!inlineEditEventId || !editingEvent) {
      autoSaveBaselineRef.current = null;
      setAutoSaveStatus("idle");
      return;
    }
    // Skip the first effect run after openEditEvent (initial form sync)
    if (autoSaveBaselineRef.current !== editingEvent.id) {
      autoSaveBaselineRef.current = editingEvent.id;
      return;
    }
    if (!eventForm.title.trim()) return;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    setAutoSaveStatus("saving");
    autoSaveTimerRef.current = setTimeout(async () => {
      const evId = editingEvent.id;
      const blockId = editingEvent.block_id;
      const payload = {
        title: eventForm.title.trim(),
        start_time: eventForm.start_time || null,
        end_time: eventForm.end_time || null,
        vendor_id: eventForm.vendor_ids[0] || null,
        description: eventForm.description.trim() || null,
        location_name: eventForm.location_name.trim() || null,
        item_date: eventForm.item_date || null,
        cost: eventForm.cost ? parseFloat(eventForm.cost) : null,
        notes: eventForm.notes.trim() || null,
        confirmation_number: eventForm.confirmation_number.trim() || null,
        status: eventForm.status || "drafting",
        client_visible: eventForm.client_visible !== false,
        client_editable: eventForm.client_editable !== false,
      };
      try {
        await (supabase.from("block_events" as any) as any).update(payload).eq("id", evId);
        await Promise.all([
          (supabase.from("block_event_vendors" as any) as any).delete().eq("block_event_id", evId),
          (supabase.from("block_event_tags" as any) as any).delete().eq("block_event_id", evId),
        ]);
        const ins: Promise<any>[] = [];
        if (eventForm.vendor_ids.length > 0) {
          ins.push((supabase.from("block_event_vendors" as any) as any).insert(eventForm.vendor_ids.map(vid => ({ block_event_id: evId, vendor_id: vid }))));
        }
        if (eventForm.tag_ids.length > 0) {
          ins.push((supabase.from("block_event_tags" as any) as any).insert(eventForm.tag_ids.map(tid => ({ block_event_id: evId, label_id: tid }))));
        }
        await Promise.all(ins);

        // Optimistically update local state
        setEvents(prev => {
          const next = { ...prev };
          const list = next[blockId] || [];
          next[blockId] = list.map(e => e.id === evId ? ({ ...e, ...payload } as BlockEvent) : e);
          return next;
        });
        setEventVendors(prev => ({ ...prev, [evId]: eventForm.vendor_ids }));
        setEventTags(prev => ({ ...prev, [evId]: eventForm.tag_ids }));
        setAutoSaveStatus("saved");
        setTimeout(() => setAutoSaveStatus(s => s === "saved" ? "idle" : s), 1200);
      } catch {
        setAutoSaveStatus("idle");
      }
    }, 800);

    return () => { if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current); };
  }, [eventForm, inlineEditEventId, editingEvent]);


  const LABEL_COLORS = ["#ef4444","#f97316","#eab308","#22c55e","#06b6d4","#3b82f6","#6366f1","#a855f7","#ec4899","#78716c"];

  const renderInlineEditForm = (ev: BlockEvent) => {
    if (inlineEditEventId !== ev.id) return null;
    return (
      <form onSubmit={saveEvent} className="mx-2 mb-2 p-3 rounded-lg border border-accent/30 bg-accent/5 space-y-2.5 animate-in slide-in-from-top-2 duration-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-accent">Edit Event</span>
            {autoSaveStatus === "saving" && <span className="text-[10px] text-muted-foreground flex items-center gap-1"><Loader2 className="w-2.5 h-2.5 animate-spin" /> Saving…</span>}
            {autoSaveStatus === "saved" && <span className="text-[10px] text-emerald-600">Saved</span>}
          </div>
          <button type="button" onClick={() => { setInlineEditEventId(null); setEditingEvent(null); resetEventForm(); }} className="text-muted-foreground hover:text-foreground p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <Input placeholder="Event title *" required value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} className="h-8 text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <Input type="time" value={eventForm.start_time} onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })} className="h-8 text-xs" placeholder="Start" />
          <Input type="time" value={eventForm.end_time} onChange={(e) => setEventForm({ ...eventForm, end_time: e.target.value })} className="h-8 text-xs" placeholder="End" />
        </div>
        {/* Vendors — checkbox list of event-associated vendors */}
        <div>
          <label className="text-[10px] text-muted-foreground mb-1.5 block flex items-center gap-1"><User className="w-2.5 h-2.5" /> Companies</label>
          {(() => {
            const tripVendorIds = tripVendorRecords.map(tv => tv.vendor_id);
            const availableVendors = allVendors.filter(v => tripVendorIds.includes(v.id));
            const allSelected = availableVendors.length > 0 && availableVendors.every(v => eventForm.vendor_ids.includes(v.id));
            
            if (availableVendors.length === 0) {
              return <p className="text-[10px] text-muted-foreground italic">No companies assigned to this event yet.</p>;
            }
            
            return (
              <div className="space-y-1 max-h-[140px] overflow-y-auto rounded-md border border-border/50 p-2">
                {/* Select All */}
                <label className="flex items-center gap-2 cursor-pointer py-1 px-1 rounded hover:bg-muted/50 transition-colors border-b border-border/30 pb-1.5 mb-1">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setEventForm(prev => ({ ...prev, vendor_ids: [...new Set([...prev.vendor_ids, ...availableVendors.map(v => v.id)])] }));
                      } else {
                        const avIds = new Set(availableVendors.map(v => v.id));
                        setEventForm(prev => ({ ...prev, vendor_ids: prev.vendor_ids.filter(id => !avIds.has(id)) }));
                      }
                    }}
                  />
                  <span className="text-[11px] font-medium text-foreground">Select All</span>
                </label>
                {availableVendors.map(v => (
                  <label key={v.id} className="flex items-center gap-2 cursor-pointer py-1 px-1 rounded hover:bg-muted/50 transition-colors">
                    <Checkbox
                      checked={eventForm.vendor_ids.includes(v.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setEventForm(prev => ({ ...prev, vendor_ids: [...prev.vendor_ids, v.id] }));
                        } else {
                          setEventForm(prev => ({ ...prev, vendor_ids: prev.vendor_ids.filter(id => id !== v.id) }));
                        }
                      }}
                    />
                    <span className="text-[11px] text-foreground">{v.name}</span>
                    {v.category && <span className="text-[9px] text-muted-foreground">({v.category})</span>}
                  </label>
                ))}
              </div>
            );
          })()}
        </div>
        {/* Location */}
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3 h-3 text-muted-foreground shrink-0" />
          <Input placeholder="Location" value={eventForm.location_name} onChange={(e) => setEventForm({ ...eventForm, location_name: e.target.value })} className="h-7 text-xs" />
        </div>
        {/* Date */}
        <div className="flex items-center gap-1.5">
          <Clock className="w-3 h-3 text-muted-foreground shrink-0" />
          <Input type="date" value={eventForm.item_date} onChange={(e) => setEventForm({ ...eventForm, item_date: e.target.value })} className="h-7 text-xs" />
        </div>
        {/* Description (rich text) */}
        <div>
          <label className="text-[10px] text-muted-foreground mb-1 block">Description</label>
          <RichTextEditor content={eventForm.description} onChange={(html) => setEventForm({ ...eventForm, description: html })} placeholder="Description…" compact />
        </div>
        {/* Notes */}
        <div>
          <label className="text-[10px] text-muted-foreground mb-1 block">Internal Notes</label>
          <RichTextEditor content={eventForm.notes} onChange={(html) => setEventForm({ ...eventForm, notes: html })} placeholder="Internal notes…" compact />
        </div>
        {/* Client visibility + Lock */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] text-muted-foreground mb-1 block">Client</label>
            <button
              type="button"
              onClick={() => setEventForm({ ...eventForm, client_visible: !eventForm.client_visible })}
              className={`h-8 w-full rounded-md border text-xs flex items-center justify-center gap-1.5 transition-colors ${eventForm.client_visible ? "bg-primary/10 border-primary text-primary" : "bg-muted border-border text-muted-foreground"}`}
            >
              {eventForm.client_visible ? <><Eye className="w-3 h-3" /> Visible</> : <><EyeOff className="w-3 h-3" /> Hidden</>}
            </button>
          </div>
          <div>
            <label className="text-[10px] text-muted-foreground mb-1 block">Lock</label>
            <button
              type="button"
              onClick={() => setEventForm({ ...eventForm, client_editable: !eventForm.client_editable })}
              className={`h-8 w-full rounded-md border text-xs flex items-center justify-center gap-1.5 transition-colors ${eventForm.client_editable ? "bg-muted border-border text-muted-foreground" : "bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-400"}`}
            >
              {eventForm.client_editable ? <><Unlock className="w-3 h-3" /> Unlocked</> : <><Lock className="w-3 h-3" /> Locked</>}
            </button>
          </div>
        </div>
        {/* Itinerary Labels — searchable picker with color groups */}
        <div>
          <label className="text-[10px] text-muted-foreground mb-1 block flex items-center gap-1"><Tag className="w-2.5 h-2.5" /> Labels</label>
          <ItineraryLabelPicker
            orgId={orgId}
            selectedIds={eventForm.tag_ids}
            onChange={(ids) => setEventForm(prev => ({ ...prev, tag_ids: ids }))}
            labels={allTags}
            groups={labelGroups}
            onRefresh={refreshLabels}
            compact
          />
        </div>
        <div className="flex gap-2 pt-1">
          <Button type="button" size="sm" onClick={() => { setInlineEditEventId(null); setEditingEvent(null); resetEventForm(); }} className="flex-1 h-7 text-xs gap-1">
            Done
          </Button>
        </div>
      </form>
    );
  };

  const toggleCollapse = (blockId: string) => {
    setCollapsedBlocks(prev => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId); else next.add(blockId);
      return next;
    });
  };

  const getLocationName = (block: ItineraryBlock) => {
    if (block.location_vendor_id) {
      return vendors.find(v => v.id === block.location_vendor_id)?.name || block.location_name || null;
    }
    return block.location_name || null;
  };

  const getVendorName = (vendorId: string | null) => {
    if (!vendorId) return null;
    return vendors.find(v => v.id === vendorId)?.name || null;
  };

  const assignStaff = async (blockId: string, userId: string) => {
    await (supabase.from("staff_assignments" as any) as any).insert({ block_id: blockId, user_id: userId });
    toast.success("Staff assigned");
    fetchAll();
  };

  const unassignStaff = async (assignmentId: string) => {
    await (supabase.from("staff_assignments" as any) as any).delete().eq("id", assignmentId);
    toast.success("Staff unassigned");
    fetchAll();
  };

  const updateStaffNote = async (assignmentId: string, note: string) => {
    await (supabase.from("staff_assignments" as any) as any).update({ note: note || null }).eq("id", assignmentId);
    toast.success("Note saved");
    fetchAll();
  };

  const getBlockAssignments = (blockId: string) =>
    staffAssignments.filter(sa => sa.block_id === blockId);

  const getStaffName = (userId: string) => {
    const s = staffUsers.find(su => su.user_id === userId);
    return s?.name || s?.email || "Unknown";
  };

  // === TEMPLATES ===
  const fetchTemplates = async () => {
    const { data } = await supabase.from("itinerary_templates" as any).select("*").eq("org_id", orgId).order("name") as any;
    setTemplates(data || []);
  };

  const saveAsTemplate = async () => {
    if (!templateName.trim()) { toast.error("Template name is required"); return; }
    const templateData = blocks.map(b => ({
      title: b.title,
      start_time: b.start_time,
      end_time: b.end_time,
      location_name: b.location_name,
      events: (events[b.id] || []).map(ev => ({
        title: ev.title,
        start_time: ev.start_time,
        description: ev.description,
      })),
    }));
    await (supabase.from("itinerary_templates" as any) as any).insert({
      org_id: orgId,
      name: templateName.trim(),
      description: templateDesc.trim() || null,
      template_data: templateData,
      created_by: user?.id,
    });
    toast.success("Template saved!");
    setShowSaveTemplate(false);
    setTemplateName("");
    setTemplateDesc("");
  };

  const applyTemplate = async (template: any) => {
    if (blocks.length > 0 && !window.confirm("This will add template blocks to your existing itinerary. Continue?")) return;
    setSaving(true);
    const templateBlocks = template.template_data || [];
    for (let i = 0; i < templateBlocks.length; i++) {
      const tb = templateBlocks[i];
      const { data: newBlock } = await (supabase.from("itinerary_blocks" as any) as any)
        .insert({
          trip_id: tripId,
          title: tb.title,
          start_time: tb.start_time || null,
          end_time: tb.end_time || null,
          item_date: isSingleDay ? tripStartDate : null,
          location_name: tb.location_name || null,
          sort_order: blocks.length + i,
        })
        .select("id")
        .single();
      if (newBlock && tb.events?.length) {
        const eventInserts = tb.events.map((ev: any, j: number) => ({
          block_id: newBlock.id,
          title: ev.title,
          start_time: ev.start_time || null,
          description: ev.description || null,
          sort_order: j,
        }));
        await (supabase.from("block_events" as any) as any).insert(eventInserts);
      }
    }
    setSaving(false);
    toast.success(`Template "${template.name}" applied!`);
    setShowTemplateDialog(false);
    fetchAll();
  };

  const deleteTemplate = async (id: string) => {
    if (!window.confirm("Delete this template?")) return;
    await (supabase.from("itinerary_templates" as any) as any).delete().eq("id", id);
    toast.success("Template deleted");
    fetchTemplates();
  };

  // === BULK TIME-SHIFT ===
  const toggleEventSelection = (eventId: string) => {
    setSelectedEvents(prev => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId); else next.add(eventId);
      return next;
    });
  };

  const toggleBlockSelection = (blockId: string) => {
    setSelectedBlocks(prev => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId); else next.add(blockId);
      return next;
    });
    // Also select/deselect all events in this block
    const blockEvts = events[blockId] || [];
    setSelectedEvents(prev => {
      const next = new Set(prev);
      const allSelected = blockEvts.every(e => prev.has(e.id));
      blockEvts.forEach(e => allSelected ? next.delete(e.id) : next.add(e.id));
      return next;
    });
  };

  const applyBulkShift = async () => {
    if (shiftMinutes <= 0) { toast.error("Enter a positive number of minutes"); return; }
    const delta = shiftDirection === "forward" ? shiftMinutes : -shiftMinutes;
    setSaving(true);

    const shiftTime = (t: string | null): string | null => {
      if (!t) return null;
      const [h, m] = t.slice(0, 5).split(":").map(Number);
      const total = h * 60 + m + delta;
      if (total < 0 || total >= 1440) return t; // don't wrap past midnight
      const hh = String(Math.floor(total / 60)).padStart(2, "0");
      const mm = String(total % 60).padStart(2, "0");
      return `${hh}:${mm}`;
    };

    // Shift selected blocks
    for (const blockId of selectedBlocks) {
      const block = blocks.find(b => b.id === blockId);
      if (block) {
        await (supabase.from("itinerary_blocks" as any) as any).update({
          start_time: shiftTime(block.start_time),
          end_time: shiftTime(block.end_time),
        }).eq("id", blockId);
      }
    }

    // Shift selected events
    for (const eventId of selectedEvents) {
      const ev = Object.values(events).flat().find(e => e.id === eventId);
      if (ev) {
        await (supabase.from("block_events" as any) as any).update({
          start_time: shiftTime(ev.start_time),
          end_time: shiftTime(ev.end_time),
        }).eq("id", eventId);
      }
    }

    setSaving(false);
    setShowBulkShift(false);
    setSelectedEvents(new Set());
    setSelectedBlocks(new Set());
    setShiftMinutes(0);
    toast.success(`Shifted ${selectedBlocks.size + selectedEvents.size} items by ${shiftMinutes} minutes`);
    fetchAll();
  };

  // === BULK EDIT actions on selected events ===
  const bulkApplyLabel = async (labelId: string) => {
    const ids = Array.from(selectedEvents);
    if (ids.length === 0) { toast.error("Select events first"); return; }
    setBulkBusy(true);
    const rows = ids.map(eid => ({ block_event_id: eid, label_id: labelId }));
    const { error } = await (supabase.from("block_event_tags" as any) as any).upsert(rows, { onConflict: "block_event_id,label_id", ignoreDuplicates: true });
    if (error) {
      // fallback per-row insert
      for (const r of rows) { await (supabase.from("block_event_tags" as any) as any).insert(r); }
    }
    setBulkBusy(false);
    setBulkLabelOpen(false);
    setBulkLabelSearch("");
    toast.success(`Label applied to ${ids.length} event${ids.length === 1 ? "" : "s"}`);
    fetchAll();
  };

  const bulkSetStatus = async (status: string) => {
    const ids = Array.from(selectedEvents);
    if (ids.length === 0) { toast.error("Select events first"); return; }
    setBulkBusy(true);
    const { error } = await (supabase.from("block_events" as any) as any).update({ status }).in("id", ids);
    setBulkBusy(false);
    if (error) { toast.error("Failed to update status"); return; }
    toast.success(`Status set on ${ids.length} event${ids.length === 1 ? "" : "s"}`);
    fetchAll();
  };

  const bulkDeleteEvents = async () => {
    const ids = Array.from(selectedEvents);
    if (ids.length === 0) return;
    if (!window.confirm(`Delete ${ids.length} event${ids.length === 1 ? "" : "s"}? This cannot be undone.`)) return;
    setBulkBusy(true);
    await (supabase.from("block_event_vendors" as any) as any).delete().in("block_event_id", ids);
    await (supabase.from("block_event_tags" as any) as any).delete().in("block_event_id", ids);
    const { error } = await (supabase.from("block_events" as any) as any).delete().in("id", ids);
    setBulkBusy(false);
    if (error) { toast.error("Failed to delete"); return; }
    toast.success(`Deleted ${ids.length} event${ids.length === 1 ? "" : "s"}`);
    setSelectedEvents(new Set());
    fetchAll();
  };

  const applyCascade = async (mode: "after" | "before" | "all" | "none") => {
    if (!cascadePrompt) return;
    if (mode === "none") { setCascadePrompt(null); return; }
    const { deltaMin, blockId, eventId } = cascadePrompt;
    const blockEvts = events[blockId] || [];
    const idx = blockEvts.findIndex(e => e.id === eventId);
    let targets: BlockEvent[] = [];
    if (mode === "after") targets = blockEvts.slice(idx + 1);
    else if (mode === "before") targets = blockEvts.slice(0, idx);
    else if (mode === "all") targets = blockEvts.filter(e => e.id !== eventId);

    const shiftTime = (t: string | null): string | null => {
      if (!t) return null;
      const [h, m] = t.slice(0, 5).split(":").map(Number);
      const total = h * 60 + m + deltaMin;
      if (total < 0 || total >= 1440) return t;
      return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
    };
    for (const ev of targets) {
      await (supabase.from("block_events" as any) as any).update({
        start_time: shiftTime(ev.start_time),
        end_time: shiftTime(ev.end_time),
      }).eq("id", ev.id);
    }
    toast.success(`Shifted ${targets.length} event${targets.length === 1 ? "" : "s"}`);
    setCascadePrompt(null);
    fetchAll();
  };

  const generateVendorPdf = async () => {
    if (!pdfVendorId) { toast.error("Select a vendor"); return; }
    setGeneratingPdf(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");
      const res = await supabase.functions.invoke("generate-itinerary-pdf", {
        body: { tripId, vendorId: pdfVendorId },
      });
      if (res.error) throw new Error(res.error.message);
      const { html } = res.data;
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: any) {
      toast.error(err.message || "Failed to generate PDF");
    }
    setGeneratingPdf(false);
    setShowVendorPdf(false);
  };

  // === FULL ITINERARY PDF (no vendor filter) ===
  const handleDownloadFullPdf = async () => {
    if (!pdfIncludeItinerary && !pdfIncludeVendorList) {
      toast.error("Select at least one section to include");
      return;
    }
    setGeneratingPdf(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");
      const res = await supabase.functions.invoke("generate-itinerary-pdf", {
        body: { tripId, includeItinerary: pdfIncludeItinerary, includeVendorList: pdfIncludeVendorList, attachmentMode: pdfAttachmentMode, audience: pdfAudience, hideInternalNotes: pdfHideInternalNotes, designId: pdfDesignId || null, vendorId: pdfFilterVendorId && pdfFilterVendorId !== "all" ? pdfFilterVendorId : undefined },
      });
      if (res.error) throw new Error(res.error.message);
      const { html } = res.data;
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: any) {
      toast.error(err.message || "Failed to generate PDF");
    }
    setGeneratingPdf(false);
    setShowPdfOptions(false);
  };

  const handleFileUpload = async (eventId: string, file: File) => {
    setUploadingFile(true);
    const ext = file.name.split(".").pop();
    const filePath = `${tripId}/${eventId}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("itinerary-files").upload(filePath, file);
    if (uploadError) { toast.error("Upload failed"); setUploadingFile(false); return; }
    const { data: { publicUrl } } = supabase.storage.from("itinerary-files").getPublicUrl(filePath);
    await (supabase.from("block_events" as any) as any).update({ file_url: publicUrl, file_name: file.name }).eq("id", eventId);
    toast.success("File attached!");
    setUploadingFile(false);
    fetchAll();
  };

  const removeFileAttachment = async (eventId: string) => {
    await (supabase.from("block_events" as any) as any).update({ file_url: null, file_name: null }).eq("id", eventId);
    toast.success("File removed");
    fetchAll();
  };

  // Unique vendors used in events (for vendor-specific PDF)
  const usedVendorIds = new Set(Object.values(eventVendors).flat());
  const usedVendors = allVendors.filter(v => usedVendorIds.has(v.id));

  // Block id -> item_date map (for events without their own date)
  const blockDateMap = useMemo(() => {
    const m: Record<string, string | null> = {};
    blocks.forEach(b => { m[b.id] = b.item_date || null; });
    return m;
  }, [blocks]);

  const eventEffectiveDate = (e: BlockEvent): string => e.item_date || blockDateMap[e.block_id] || "";

  const compareEvents = (a: BlockEvent, b: BlockEvent) => {
    const da = eventEffectiveDate(a);
    const db = eventEffectiveDate(b);
    if (da && db && da !== db) return da.localeCompare(db);
    if (da && !db) return -1;
    if (!da && db) return 1;
    if (a.start_time && b.start_time) {
      const cmp = a.start_time.localeCompare(b.start_time);
      if (cmp !== 0) return cmp;
      return a.sort_order - b.sort_order;
    }
    if (a.start_time) return -1;
    if (b.start_time) return 1;
    return a.sort_order - b.sort_order;
  };

  // Flat view: all events across all blocks, sorted by date then time
  const allFlatEvents = Object.values(events).flat().sort(compareEvents);

  // Get or create a default block for flat mode
  const getOrCreateDefaultBlock = async (): Promise<string> => {
    const defaultBlock = blocks.find(b => b.title === "__default__");
    if (defaultBlock) return defaultBlock.id;
    const { data } = await (supabase.from("itinerary_blocks" as any) as any)
      .insert({ trip_id: tripId, title: "__default__", sort_order: 0 })
      .select("id")
      .single();
    if (data?.id) {
      await fetchAll();
      return data.id;
    }
    throw new Error("Failed to create default block");
  };

  // Convert from Blocks → Timeline: move all events into __default__ block, delete named blocks
  const switchToTimeline = async () => {
    setSwitching(true);
    try {
      const defaultBlockId = await getOrCreateDefaultBlock();
      const namedBlocks = blocks.filter(b => b.title !== "__default__");
      // Move all events from named blocks to the default block
      for (const block of namedBlocks) {
        const blockEvts = events[block.id] || [];
        for (const ev of blockEvts) {
          await (supabase.from("block_events" as any) as any).update({ block_id: defaultBlockId }).eq("id", ev.id);
        }
        // Delete the named block (now empty)
        await (supabase.from("itinerary_blocks" as any) as any).delete().eq("id", block.id);
      }
      setViewMode("flat");
      try { localStorage.setItem(`itinerary-view-${tripId}`, "flat"); } catch {}
      toast.success("Converted to timeline");
      fetchAll();
    } catch {
      toast.error("Failed to convert to timeline");
    }
    setSwitching(false);
  };

  // Convert from Timeline → Blocks: move all __default__ events into a new named block
  const switchToBlocks = async (blockName: string) => {
    setSwitching(true);
    try {
      const defaultBlock = blocks.find(b => b.title === "__default__");
      const defaultEvents = defaultBlock ? (events[defaultBlock.id] || []) : [];
      // Create the new named block
      const { data: newBlock } = await (supabase.from("itinerary_blocks" as any) as any)
        .insert({ trip_id: tripId, title: blockName.trim(), sort_order: blocks.filter(b => b.title !== "__default__").length })
        .select("id")
        .single();
      if (!newBlock?.id) throw new Error("Failed to create block");
      // Move all default events to the new block
      for (const ev of defaultEvents) {
        await (supabase.from("block_events" as any) as any).update({ block_id: newBlock.id }).eq("id", ev.id);
      }
      // Delete the __default__ block
      if (defaultBlock) {
        await (supabase.from("itinerary_blocks" as any) as any).delete().eq("id", defaultBlock.id);
      }
      setViewMode("blocks");
      try { localStorage.setItem(`itinerary-view-${tripId}`, "blocks"); } catch {}
      setShowSwitchToBlocksDialog(false);
      setSwitchBlockName("");
      toast.success("Converted to blocks");
      fetchAll();
    } catch {
      toast.error("Failed to convert to blocks");
    }
    setSwitching(false);
  };

  const handleToggleToTimeline = () => {
    const namedBlocks = blocks.filter(b => b.title !== "__default__");
    const hasNamedEvents = namedBlocks.some(b => (events[b.id] || []).length > 0);
    if (namedBlocks.length === 0 || !hasNamedEvents) {
      // No blocks or no events in blocks — just switch
      setViewMode("flat");
      try { localStorage.setItem(`itinerary-view-${tripId}`, "flat"); } catch {}
      return;
    }
    if (window.confirm("Switching to Timeline will merge all block events into a single chronological list. The blocks will be removed. Continue?")) {
      switchToTimeline();
    }
  };

  const handleToggleToBlocks = () => {
    const defaultBlock = blocks.find(b => b.title === "__default__");
    const defaultEvents = defaultBlock ? (events[defaultBlock.id] || []) : [];
    if (defaultEvents.length === 0) {
      // No timeline events — just switch
      setViewMode("blocks");
      try { localStorage.setItem(`itinerary-view-${tripId}`, "blocks"); } catch {}
      return;
    }
    setSwitchBlockName("");
    setShowSwitchToBlocksDialog(true);
  };

  const openAddEventFlat = async () => {
    try {
      const blockId = await getOrCreateDefaultBlock();
      resetEventForm();
      setEditingEvent(null);
      setShowEventForm(blockId);
    } catch {
      toast.error("Failed to prepare event form");
    }
  };

  const handleFlatDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const flatEvts = Object.values(events).flat().sort(compareEvents);
    const oldIndex = flatEvts.findIndex(e => e.id === active.id);
    const newIndex = flatEvts.findIndex(e => e.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const movedEvent = flatEvts[oldIndex];
    const targetEvent = flatEvts[newIndex];

    // Calculate the new time for the dragged event based on its new position
    const calcNewTime = (): { start_time: string | null; end_time: string | null } => {
      const movedDuration = (() => {
        if (movedEvent.start_time && movedEvent.end_time) {
          const [sh, sm] = movedEvent.start_time.slice(0, 5).split(":").map(Number);
          const [eh, em] = movedEvent.end_time.slice(0, 5).split(":").map(Number);
          return (eh * 60 + em) - (sh * 60 + sm);
        }
        return 0;
      })();

      if (newIndex < oldIndex) {
        // Dragged upward — take the target event's start time
        const newStart = targetEvent.start_time?.slice(0, 5) || null;
        if (newStart && movedDuration > 0) {
          const [h, m] = newStart.split(":").map(Number);
          const endMin = h * 60 + m + movedDuration;
          const newEnd = `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
          return { start_time: newStart, end_time: newEnd };
        }
        return { start_time: newStart, end_time: newStart };
      } else {
        // Dragged downward — place right after the target event ends
        const afterTime = targetEvent.end_time?.slice(0, 5) || targetEvent.start_time?.slice(0, 5) || null;
        if (afterTime && movedDuration > 0) {
          const [h, m] = afterTime.split(":").map(Number);
          const endMin = h * 60 + m + movedDuration;
          const newEnd = `${String(Math.floor(endMin / 60)).padStart(2, "0")}:${String(endMin % 60).padStart(2, "0")}`;
          return { start_time: afterTime, end_time: newEnd };
        }
        return { start_time: afterTime, end_time: afterTime };
      }
    };

    // If the moved event already shares the target's start time and date,
    // preserve its existing times — only the sort_order should change so
    // events at the same time appear in the user's dragged order.
    const sameDate = eventEffectiveDate(movedEvent) === eventEffectiveDate(targetEvent);
    const sameStart = !!movedEvent.start_time && movedEvent.start_time === targetEvent.start_time;
    const newTimes = (sameDate && sameStart)
      ? { start_time: movedEvent.start_time, end_time: movedEvent.end_time }
      : calcNewTime();

    // Reorder the array
    const reordered = [...flatEvts];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);

    // Optimistic local state update — no loading flash
    setEvents(prev => {
      const next = { ...prev };
      for (const blockId of Object.keys(next)) {
        next[blockId] = next[blockId].map(ev => {
          const newIdx = reordered.findIndex(r => r.id === ev.id);
          if (ev.id === movedEvent.id) {
            return { ...ev, sort_order: newIdx >= 0 ? newIdx : ev.sort_order, start_time: newTimes.start_time, end_time: newTimes.end_time };
          }
          return newIdx >= 0 ? { ...ev, sort_order: newIdx } : ev;
        });
      }
      return next;
    });

    // Persist to DB in the background
    const updates = reordered.map((ev, i) => {
      if (ev.id === movedEvent.id) {
        return (supabase.from("block_events" as any) as any).update({
          sort_order: i,
          start_time: newTimes.start_time,
          end_time: newTimes.end_time,
        }).eq("id", ev.id);
      }
      return (supabase.from("block_events" as any) as any).update({ sort_order: i }).eq("id", ev.id);
    });
    await Promise.all(updates);
    toast.success("Time updated");
  }, [events]);

  const startInlineEdit = (ev: BlockEvent) => {
    setInlineEditId(ev.id);
    setInlineForm({ title: ev.title, start_time: ev.start_time?.slice(0, 5) || "", end_time: ev.end_time?.slice(0, 5) || "", description: ev.description || "" });
  };

  const saveInlineEdit = async (evId: string) => {
    const payload = {
      title: inlineForm.title.trim() || "Untitled",
      start_time: inlineForm.start_time || null,
      end_time: inlineForm.end_time || null,
      description: inlineForm.description.trim() || null,
    };
    // Optimistic
    setEvents(prev => {
      const next = { ...prev };
      for (const blockId of Object.keys(next)) {
        next[blockId] = next[blockId].map(ev => ev.id === evId ? { ...ev, ...payload } : ev);
      }
      return next;
    });
    setInlineEditId(null);
    await (supabase.from("block_events" as any) as any).update(payload).eq("id", evId);
    toast.success("Saved");
  };

  // === CSV IMPORT ===
  const CSV_FIELDS = [
    { key: "title", label: "Title", required: true },
    { key: "item_date", label: "Date" },
    { key: "start_time", label: "Start Time" },
    { key: "end_time", label: "End Time" },
    { key: "description", label: "Description" },
    { key: "notes", label: "Notes" },
    { key: "cost", label: "Cost" },
    { key: "confirmation_number", label: "Confirmation #" },
    { key: "vendor", label: "Company Name" },
    { key: "tags", label: "Tags" },
  ];

  const resetCsvImport = () => {
    setCsvStep("upload");
    setCsvHeaders([]);
    setCsvRows([]);
    setCsvMappings({});
    setCsvImportCount(0);
    setCsvUnknownTags([]);
    setCsvPasteText("");
  };

  // Extract all distinct tag values from the parsed CSV rows
  const extractCsvTagValues = (): string[] => {
    const tagsCol = csvMappings.tags;
    if (!tagsCol) return [];
    const headerIdx: Record<string, number> = {};
    csvHeaders.forEach((h, i) => headerIdx[h] = i);
    const idx = headerIdx[tagsCol];
    if (idx === undefined) return [];
    const set = new Set<string>();
    csvRows.forEach(row => {
      const raw = row[idx]?.trim();
      if (!raw) return;
      raw.split(/[,;]/).map(t => t.trim()).filter(Boolean).forEach(t => set.add(t));
    });
    return Array.from(set);
  };

  const TAG_COLOR_PRESETS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#6b7280"];

  const parseCsvText = (text: string) => {
    // Detect delimiter (comma or tab)
    const firstLine = text.split(/\r?\n/).find(l => l.trim()) || "";
    const delimiter = firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) { toast.error("CSV must have a header row and at least one data row"); return; }
    const splitLine = (line: string): string[] => {
      const result: string[] = [];
      let current = "";
      let inQuotes = false;
      for (const char of line) {
        if (char === '"') { inQuotes = !inQuotes; }
        else if (char === delimiter && !inQuotes) { result.push(current.trim()); current = ""; }
        else { current += char; }
      }
      result.push(current.trim());
      return result.map(c => c.replace(/^"|"$/g, ""));
    };
    const headers = splitLine(lines[0]);
    const rows = lines.slice(1).map(splitLine);
    setCsvHeaders(headers);
    setCsvRows(rows);
    const autoMap: Record<string, string> = {};
    CSV_FIELDS.forEach(f => {
      const match = headers.find(h => h.toLowerCase().replace(/[_\s#]/g, "") === f.label.toLowerCase().replace(/[_\s#]/g, ""));
      if (match) autoMap[f.key] = match;
    });
    setCsvMappings(autoMap);
    setCsvStep("map");
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      parseCsvText(text);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCsvImport = async () => {
    if (!csvMappings.title) { toast.error("Title mapping is required"); return; }
    // Detect unrecognized tags BEFORE importing
    if (csvMappings.tags) {
      const allCsvTags = extractCsvTagValues();
      const knownNames = new Set(allTags.map(t => t.name.toLowerCase()));
      const unknown = allCsvTags.filter(t => !knownNames.has(t.toLowerCase()));
      if (unknown.length > 0) {
        setCsvUnknownTags(unknown.map((t, i) => ({
          original: t,
          name: t,
          group_id: null,
          new_group_name: "",
          color: TAG_COLOR_PRESETS[i % TAG_COLOR_PRESETS.length],
        })));
        setCsvStep("review-tags");
        return;
      }
    }
    await executeCsvImport(allTags);
  };

  const handleCreateUnknownTagsAndImport = async () => {
    if (!orgId) { toast.error("Organization not loaded"); return; }
    setCsvStep("importing");
    try {
      // Create new groups first (de-dup by name)
      const newGroupNames = Array.from(new Set(
        csvUnknownTags
          .filter(t => !t.group_id && t.new_group_name.trim())
          .map(t => t.new_group_name.trim())
      ));
      const groupIdByName: Record<string, string> = {};
      labelGroups.forEach(g => { groupIdByName[g.name.toLowerCase()] = g.id; });
      for (const gn of newGroupNames) {
        if (groupIdByName[gn.toLowerCase()]) continue;
        const { data: gRow, error: gErr } = await (supabase.from("itinerary_label_groups" as any) as any)
          .insert({ org_id: orgId, name: gn, color: "#6b7280" })
          .select("id, name, color")
          .single();
        if (gErr || !gRow) { throw gErr || new Error("Failed to create group"); }
        groupIdByName[gn.toLowerCase()] = (gRow as any).id;
      }

      // Create new tags
      const createdTags: EventTagRow[] = [];
      for (const t of csvUnknownTags) {
        const groupId = t.group_id || (t.new_group_name.trim() ? groupIdByName[t.new_group_name.trim().toLowerCase()] : null);
        const { data: tRow, error: tErr } = await (supabase.from("itinerary_labels" as any) as any)
          .insert({ org_id: orgId, name: t.name.trim(), color: t.color, group_id: groupId })
          .select("id, name, color, group_id")
          .single();
        if (tErr || !tRow) { throw tErr || new Error("Failed to create tag"); }
        createdTags.push(tRow as EventTagRow);
      }

      const merged = [...allTags, ...createdTags];
      // Map original CSV tag string -> id
      const originalToId: Record<string, string> = {};
      csvUnknownTags.forEach(ut => {
        const created = createdTags.find(c => c.name.toLowerCase() === ut.name.trim().toLowerCase());
        if (created) originalToId[ut.original.toLowerCase()] = created.id;
      });
      await executeCsvImport(merged, originalToId);
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Failed to create tags");
      setCsvStep("review-tags");
    }
  };

  const executeCsvImport = async (
    tagPool: EventTagRow[],
    extraOriginalToId: Record<string, string> = {}
  ) => {
    setCsvStep("importing");
    try {
      const blockId = await getOrCreateDefaultBlock();
      const headerIdx: Record<string, number> = {};
      csvHeaders.forEach((h, i) => headerIdx[h] = i);
      const existingCount = Object.values(events).flat().length;

      const vendorCol = csvMappings.vendor;
      let vendorLookup: Record<string, string> = {};
      if (vendorCol) {
        allVendors.forEach(v => { vendorLookup[v.name.toLowerCase()] = v.id; });
      }

      // Tag name (lowercased) -> id lookup
      const tagLookup: Record<string, string> = { ...extraOriginalToId };
      tagPool.forEach(t => { tagLookup[t.name.toLowerCase()] = t.id; });

      let imported = 0;
      for (let i = 0; i < csvRows.length; i++) {
        const row = csvRows[i];
        const getVal = (key: string) => {
          const header = csvMappings[key];
          if (!header) return null;
          const idx = headerIdx[header];
          return idx !== undefined ? (row[idx]?.trim() || null) : null;
        };
        const title = getVal("title");
        if (!title) continue;

        const vendorName = getVal("vendor");
        const matchedVendorId = vendorName ? (vendorLookup[vendorName.toLowerCase()] || null) : null;
        const costVal = getVal("cost");
        const tagsVal = getVal("tags");
        const tagsArr = tagsVal
          ? tagsVal.split(/[,;]/).map(t => t.trim()).filter(Boolean)
          : [];
        const matchedTagIds = Array.from(new Set(
          tagsArr.map(t => tagLookup[t.toLowerCase()]).filter(Boolean) as string[]
        ));
        const dateVal = getVal("item_date");
        let normalizedDate: string | null = null;
        if (dateVal) {
          const d = new Date(dateVal);
          if (!isNaN(d.getTime())) {
            normalizedDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
          }
        }

        const { data: insertedEvent } = await (supabase.from("block_events" as any) as any).insert({
          block_id: blockId,
          title,
          item_date: normalizedDate,
          start_time: getVal("start_time") || null,
          end_time: getVal("end_time") || null,
          description: getVal("description") || null,
          notes: getVal("notes") || null,
          cost: costVal ? parseFloat(costVal.replace(/[^0-9.-]/g, "")) || null : null,
          confirmation_number: getVal("confirmation_number") || null,
          vendor_id: matchedVendorId,
          tags: tagsArr,
          sort_order: existingCount + imported,
        }).select("id").single();

        const newEventId = (insertedEvent as any)?.id;
        if (newEventId && matchedTagIds.length > 0) {
          await (supabase.from("block_event_tags" as any) as any).insert(
            matchedTagIds.map(tid => ({ block_event_id: newEventId, label_id: tid }))
          );
        }
        imported++;
      }
      setCsvImportCount(imported);
      setCsvStep("done");

      if (viewMode === "blocks") {
        setViewMode("flat");
        localStorage.setItem(`itinerary-view-${tripId}`, "flat");
      }
      fetchAll();
    } catch (err) {
      console.error(err);
      toast.error("Import failed");
      setCsvStep("map");
    }
  };

  return (
    <div>
      <CreateItineraryDialog
        open={showCreateItinerary}
        onOpenChange={setShowCreateItinerary}
        tripId={tripId}
        orgId={orgId}
        onCreated={fetchAll}
      />
      {/* PDF Download Options Dialog */}
      <Dialog open={showPdfOptions} onOpenChange={setShowPdfOptions}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Download PDF</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Design selector */}
            {pdfDesigns.length > 0 && (
              <div>
                <p className="text-xs font-medium text-foreground mb-2">Design</p>
                <select
                  value={pdfDesignId}
                  onChange={(e) => setPdfDesignId(e.target.value)}
                  className="w-full text-xs py-2 px-2 rounded-md border border-border bg-background"
                >
                  <option value="">No design (default layout)</option>
                  {pdfDesigns.map(d => (
                    <option key={d.id} value={d.id}>{d.name}{d.is_default ? " ★" : ""}</option>
                  ))}
                </select>
              </div>
            )}
            {/* Audience preset */}
            <div>
              <p className="text-xs font-medium text-foreground mb-2">Audience</p>
              <div className="grid grid-cols-3 gap-2">
                {(["admin", "vendor", "client"] as const).map(a => (
                  <button
                    key={a}
                    onClick={() => setPdfAudience(a)}
                    className={`text-xs py-2 px-2 rounded-md border transition-colors capitalize ${
                      pdfAudience === a
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-border text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {pdfAudience === "admin" ? "Full detail including internal notes & costs." : pdfAudience === "vendor" ? "Hides costs and client notes." : "Hides items marked not visible to client."}
              </p>
            </div>
            <label className="flex items-center gap-3 cursor-pointer p-2 rounded-md hover:bg-muted/50 transition-colors">
              <Checkbox checked={pdfHideInternalNotes} onCheckedChange={(c) => setPdfHideInternalNotes(!!c)} />
              <div>
                <p className="text-sm font-medium">Hide internal notes</p>
                <p className="text-[11px] text-muted-foreground">Strip planner-only notes from output</p>
              </div>
            </label>
            <p className="text-xs text-muted-foreground">Select what to include in the PDF download.</p>
            <div className="space-y-3">
              <label className="flex items-center gap-3 cursor-pointer p-2 rounded-md hover:bg-muted/50 transition-colors">
                <Checkbox checked={pdfIncludeItinerary} onCheckedChange={(c) => setPdfIncludeItinerary(!!c)} />
                <div>
                  <p className="text-sm font-medium">Itinerary</p>
                  <p className="text-[11px] text-muted-foreground">Timeline with all events, times, and details</p>
                </div>
              </label>
              <label className="flex items-center gap-3 cursor-pointer p-2 rounded-md hover:bg-muted/50 transition-colors">
                <Checkbox checked={pdfIncludeVendorList} onCheckedChange={(c) => setPdfIncludeVendorList(!!c)} />
                <div>
                  <p className="text-sm font-medium">Company List</p>
                  <p className="text-[11px] text-muted-foreground">Summary of all assigned companies with contact info</p>
                </div>
              </label>
              <div className="border-t border-border pt-3 mt-1">
                <p className="text-xs font-medium text-foreground mb-2">Attachments</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setPdfAttachmentMode("link")}
                    className={`flex-1 text-xs py-2 px-3 rounded-md border transition-colors text-center ${
                      pdfAttachmentMode === "link"
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-border text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    📎 Show as Links
                  </button>
                  <button
                    onClick={() => setPdfAttachmentMode("image")}
                    className={`flex-1 text-xs py-2 px-3 rounded-md border transition-colors text-center ${
                      pdfAttachmentMode === "image"
                        ? "border-primary bg-primary/10 text-primary font-medium"
                        : "border-border text-muted-foreground hover:bg-muted/50"
                    }`}
                  >
                    🖼️ Show as Images
                  </button>
                </div>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {pdfAttachmentMode === "image" ? "Image files will be embedded inline in the PDF" : "Attachments will appear as clickable links"}
                </p>
              </div>
            </div>
            <div className="border-t border-border pt-3">
              <p className="text-xs font-medium text-foreground mb-2">Filter by company</p>
              <Select value={pdfFilterVendorId} onValueChange={setPdfFilterVendorId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="All companies" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All companies (full itinerary)</SelectItem>
                  {usedVendors.map(v => (
                    <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground mt-1">
                {pdfFilterVendorId !== "all"
                  ? "Only events assigned to this company will appear in the PDF."
                  : "PDF will include every event in the itinerary."}
              </p>
            </div>
            <Button onClick={handleDownloadFullPdf} disabled={generatingPdf || (!pdfIncludeItinerary && !pdfIncludeVendorList)} className="w-full gap-1.5">
              <FileText className="w-4 h-4" /> {generatingPdf ? "Generating…" : "Generate & Print"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <Clock className="w-4 h-4 text-accent" />
          </span>
          Itinerary Planner
        </h2>
        <div className="flex items-center gap-1 flex-wrap">
          {/* View mode toggle */}
          <div className="inline-flex items-center rounded-full bg-muted/60 border border-border/50 p-0.5 mr-1">
            <button
              onClick={handleToggleToTimeline}
              disabled={switching}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${viewMode === "flat" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <List className="w-3 h-3" /> Timeline
            </button>
            <button
              onClick={handleToggleToBlocks}
              disabled={switching}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${viewMode === "blocks" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Layers className="w-3 h-3" /> Blocks
            </button>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setShowCreateItinerary(true)} className="gap-1.5 text-xs text-purple-700 hover:text-purple-800 hover:bg-purple-50">
            <Sparkles className="w-3.5 h-3.5" /> Create with AI
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { setShowTemplateDialog(true); fetchTemplates(); }} className="gap-1.5 text-xs">
            <FolderOpen className="w-3.5 h-3.5" /> Templates
          </Button>
          <Button size="sm" variant="ghost" onClick={() => { resetCsvImport(); setShowCsvImport(true); }} className="gap-1.5 text-xs">
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </Button>
          {allFlatEvents.length > 0 && (
            <>
              <Button size="sm" variant={bulkEditMode ? "default" : "ghost"} onClick={() => { setBulkEditMode(v => !v); if (bulkEditMode) { setSelectedEvents(new Set()); setSelectedBlocks(new Set()); } }} className="gap-1.5 text-xs">
                <CheckSquare className="w-3.5 h-3.5" /> {bulkEditMode ? "Done" : "Bulk Edit"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setShowPdfOptions(true)} disabled={generatingPdf} className="gap-1.5 text-xs">
                <Download className="w-3.5 h-3.5" /> {generatingPdf ? "Generating…" : "Download PDF"}
              </Button>
              {usedVendors.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setShowVendorPdf(true)} className="gap-1.5 text-xs">
                  <Download className="w-3.5 h-3.5" /> Company PDF
                </Button>
              )}
            </>
          )}
          {viewMode === "blocks" && (
            <Button size="sm" variant="ghost" onClick={openAddBlock} className="gap-1.5 text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Time Block
            </Button>
          )}
          {viewMode === "flat" && (
            <Button size="sm" variant="ghost" onClick={() => openAddEventFlat()} className="gap-1.5 text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Event
            </Button>
          )}
        </div>
      </div>

      {/* Loading state */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3">
          <Loader2 className="w-5 h-5 animate-spin text-accent" />
          <p className="text-sm text-muted-foreground">Loading day planner…</p>
        </div>
      ) : /* FLAT VIEW */
      viewMode === "flat" ? (
        allFlatEvents.length === 0 ? (
          <div className="border-2 border-dashed border-border rounded-sm p-8 text-center">
            <p className="text-muted-foreground text-sm mb-2">No events yet.</p>
            <p className="text-muted-foreground text-xs">Add events to build your chronological timeline.</p>
            <Button size="sm" variant="outline" className="mt-4 gap-2" onClick={() => openAddEventFlat()}>
              <Plus className="w-4 h-4" /> Add First Event
            </Button>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleFlatDragEnd}>
            <SortableContext items={allFlatEvents.map(e => e.id)} strategy={verticalListSortingStrategy}>
              <div className="divide-y divide-border/60">
                {(() => {
                  let lastDate: string | null = null;
                  return allFlatEvents.map((ev) => {
                    const evVendorIds = eventVendors[ev.id] || [];
                    const evVendorNames = evVendorIds.map(vid => getVendorName(vid)).filter(Boolean);
                    const evTagIds = eventTags[ev.id] || [];
                    const evTagList = evTagIds.map(tid => allTags.find(t => t.id === tid)).filter(Boolean) as EventTagRow[];
                    const evDate = eventEffectiveDate(ev) || "__none__";
                    const showDateHeader = evDate !== lastDate;
                    lastDate = evDate;
                    return (
                      <div key={ev.id}>
                        {showDateHeader && (
                          <div className="flex items-center gap-2 px-2 py-2 bg-muted/40 border-y border-border sticky top-0 z-[1]">
                            <Clock className="w-3 h-3 text-accent" />
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground">
                              {evDate === "__none__" ? "No date" : fmtDateLong(evDate)}
                            </span>
                          </div>
                        )}
                        <SortableEventRow id={ev.id}>
                          <div className="group/event flex items-center gap-2 py-1.5 px-2 hover:bg-muted/30 transition-colors cursor-pointer" onDoubleClick={() => openEditEvent(ev)}>
                            {(showBulkShift || bulkEditMode) && (
                              <div className="shrink-0"><Checkbox checked={selectedEvents.has(ev.id)} onCheckedChange={() => toggleEventSelection(ev.id)} /></div>
                            )}
                            <div className="shrink-0 flex items-center gap-0">
                              <button onClick={(e) => { e.stopPropagation(); toggleEventLock(ev); }} className={`p-1 rounded hover:bg-accent/10 transition-colors ${ev.client_editable === false ? "text-amber-600" : "text-muted-foreground hover:text-accent"}`} title={ev.client_editable === false ? "Unlock event" : "Lock event"}>
                                {ev.client_editable === false ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                              </button>
                              <button onClick={(e) => { e.stopPropagation(); setRemindersFor({ eventId: ev.id, blockId: ev.block_id, title: ev.title }); }} className="text-muted-foreground hover:text-accent p-1 rounded hover:bg-accent/10 transition-colors" title="Reminders">
                                <Bell className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="shrink-0 w-[80px]">
                              {ev.start_time ? (
                                <span className="text-[11px] font-mono text-foreground leading-tight">
                                  {fmt12(ev.start_time)}{ev.end_time ? <span className="text-muted-foreground">–<br/>{fmt12(ev.end_time)}</span> : ""}
                                </span>
                              ) : (
                                <span className="text-[10px] text-muted-foreground/40">No time</span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[13px] font-medium text-foreground leading-tight break-words">{ev.title}</span>
                                {ev.client_editable === false && (
                                  <span className="text-[9px] inline-flex items-center gap-0.5 text-muted-foreground bg-muted px-1.5 py-px rounded-full" title="Locked"><Lock className="w-2 h-2" /></span>
                                )}
                                {ev.client_visible === false && (
                                  <span className="text-[9px] inline-flex items-center gap-0.5 text-muted-foreground bg-muted px-1.5 py-px rounded-full" title="Hidden from client"><EyeOff className="w-2 h-2" /></span>
                                )}
                                {evVendorNames.map((vn, i) => (
                                  <span key={i} className="inline-flex items-center gap-0.5 text-[9px] font-medium text-accent bg-accent/10 px-1.5 py-px rounded-full">
                                    <User className="w-2 h-2" /> {vn}
                                  </span>
                                ))}
                              </div>
                              {ev.location_name && (
                                <p className="text-[10px] text-muted-foreground flex items-center gap-0.5 mt-0.5 break-words"><MapPin className="w-2 h-2 shrink-0" /> {ev.location_name}</p>
                              )}
                              {ev.description && <div className="text-[11px] text-muted-foreground leading-snug mt-0.5 break-words [&_*]:!text-[11px] [&_*]:!leading-snug [&_p]:!m-0 [&_p+p]:!mt-1 [&_h1]:!font-semibold [&_h2]:!font-semibold [&_h3]:!font-semibold [&_a]:!text-primary [&_a]:!underline" dangerouslySetInnerHTML={{ __html: sanitizeHtml(ev.description) }} />}
                              {ev.file_url && (
                                <a href={ev.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[9px] text-primary hover:underline mt-0.5 break-all">
                                  <Paperclip className="w-2 h-2 shrink-0" /> {ev.file_name || "File"}
                                </a>
                              )}
                            </div>
                            {/* Labels — far right, color-coded */}
                            {evTagList.length > 0 && (
                              <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end max-w-[180px]">
                                {evTagList.map(tag => (
                                  <span key={tag.id} className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: tag.color + "20", color: tag.color, borderWidth: 1, borderColor: tag.color + "30" }}>
                                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
                                    {tag.name}
                                  </span>
                                ))}
                              </div>
                            )}
                            <div className="flex items-center gap-0 shrink-0">
                              <div className="flex items-center gap-0 opacity-0 group-hover/event:opacity-100 transition-opacity">
                                <button onClick={(e) => { e.stopPropagation(); openEditEvent(ev); }} className="text-muted-foreground hover:text-accent p-1 rounded hover:bg-accent/10" title="Edit">
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <label className="text-muted-foreground hover:text-accent p-1 rounded hover:bg-accent/10 cursor-pointer" title="Attach file">
                                  <Paperclip className="w-3 h-3" />
                                  <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(ev.id, f); e.target.value = ""; }} />
                                </label>
                                <button onClick={() => deleteEvent(ev.id)} className="text-muted-foreground hover:text-destructive p-1 rounded hover:bg-destructive/10">
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                          {renderInlineEditForm(ev)}
                        </SortableEventRow>
                      </div>
                    );
                  });
                })()}
              </div>
            </SortableContext>
          </DndContext>
        )
      ) : blocks.filter(b => b.title !== "__default__").length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-sm p-8 text-center">
          <p className="text-muted-foreground text-sm mb-2">No time blocks yet.</p>
          <p className="text-muted-foreground text-xs">Create time blocks like "Pre Ceremony", "Reception" to organize your day.</p>
          <Button size="sm" variant="outline" className="mt-4 gap-2" onClick={openAddBlock}>
            <Plus className="w-4 h-4" /> Create First Block
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.filter(b => b.title !== "__default__").map((block, blockIndex) => {
            const blockEvents = events[block.id] || [];
            const locationName = getLocationName(block);
            const isCollapsed = collapsedBlocks.has(block.id);
            const blockStaff = getBlockAssignments(block.id);
            const unassignedStaff = staffUsers.filter(su => !blockStaff.some(bs => bs.user_id === su.user_id));

            return (
              <div key={block.id} className="group/block relative">
                {/* Timeline connector */}
                {blockIndex < blocks.length - 1 && (
                  <div className="absolute left-[19px] top-[56px] bottom-[-12px] w-px bg-border z-0" />
                )}

                {/* Block Header Card */}
                <div className="relative bg-card border border-border rounded-xl overflow-hidden hover:border-accent/40 hover:shadow-sm transition-all duration-200">
                  <div className="px-4 py-3.5 flex items-center gap-3">
                    {/* Bulk-shift checkbox */}
                    {(showBulkShift || bulkEditMode) && (
                      <div className="shrink-0">
                        <Checkbox checked={selectedBlocks.has(block.id)} onCheckedChange={() => toggleBlockSelection(block.id)} />
                      </div>
                    )}
                    {/* Time pill */}
                    <div className="shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center z-10">
                      <Clock className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-sans font-semibold text-foreground text-sm">
                          {block.title === "__default__" ? `${tripName || "Event"} Timeline` : block.title}
                        </h3>
                        {block.start_time && (
                          <span className="text-[11px] font-mono font-medium text-accent bg-accent/10 px-2 py-0.5 rounded-full">
                            {fmt12(block.start_time)}
                            {block.end_time ? ` – ${fmt12(block.end_time)}` : ""}
                          </span>
                        )}
                        <Badge variant="secondary" className="text-[10px]">
                          {blockEvents.length} event{blockEvents.length !== 1 ? "s" : ""}
                        </Badge>
                      </div>
                      {locationName && (
                        <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-1">
                          <MapPin className="w-3 h-3" /> {locationName}
                        </p>
                      )}
                      {/* Staff assignments row */}
                      <div className="flex items-center gap-2 mt-2 flex-wrap">
                        {blockStaff.map((sa) => (
                          <div key={sa.id} className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                              <UserPlus className="w-3.5 h-3.5" />
                              {getStaffName(sa.user_id)}
                              <button onClick={() => unassignStaff(sa.id)} className="hover:text-destructive ml-0.5"><X className="w-3 h-3" /></button>
                            </span>
                            <button
                              onClick={() => setNoteDialogId(sa.id)}
                              className={`p-1 rounded-md transition-colors ${sa.note ? "text-accent bg-accent/10" : "text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted/50"}`}
                              title={sa.note ? "Edit note" : "Add note"}
                            >
                              <StickyNote className="w-4 h-4" />
                            </button>
                            <StaffNoteEditor
                              assignmentId={sa.id}
                              staffName={getStaffName(sa.user_id)}
                              initialNote={sa.note || ""}
                              open={noteDialogId === sa.id}
                              onOpenChange={(o) => { if (!o) setNoteDialogId(null); }}
                              onSave={updateStaffNote}
                            />
                          </div>
                        ))}
                        {staffUsers.length > 0 && unassignedStaff.length > 0 && (
                          <Popover>
                            <PopoverTrigger asChild>
                              <button className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-accent transition-colors px-2.5 py-1 rounded-full hover:bg-accent/10 border border-dashed border-muted-foreground/30 hover:border-accent/50">
                                <UserPlus className="w-3.5 h-3.5" /> Assign Staff
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-48 p-1" align="start">
                              {unassignedStaff.map((su) => (
                                <button
                                  key={su.user_id}
                                  onClick={() => assignStaff(block.id, su.user_id)}
                                  className="w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-sm transition-colors"
                                >
                                  {su.name || su.email}
                                </button>
                              ))}
                            </PopoverContent>
                          </Popover>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button onClick={() => toggleCollapse(block.id)} className="text-muted-foreground hover:text-foreground transition-colors p-1.5 rounded-md hover:bg-muted/50">
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                      <button onClick={() => openEditBlock(block)} className="text-muted-foreground hover:text-accent transition-colors p-1.5 rounded-md hover:bg-accent/10 opacity-0 group-hover/block:opacity-100">
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteBlock(block.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-md hover:bg-destructive/10 opacity-0 group-hover/block:opacity-100">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Block Events */}
                  {!isCollapsed && (
                    <div className="px-4 pb-3 pt-0">
                      {blockEvents.length === 0 ? (
                        <div className="ml-[52px] py-2">
                          <p className="text-[11px] text-muted-foreground italic">No events yet</p>
                        </div>
                      ) : (
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => handleEventDragEnd(block.id, e)}>
                          <SortableContext items={blockEvents.map(e => e.id)} strategy={verticalListSortingStrategy}>
                            <div className="ml-[32px] space-y-1">
                              {blockEvents.map((ev) => {
                                const evVendorIds = eventVendors[ev.id] || [];
                                const evVendorNames = evVendorIds.map(vid => getVendorName(vid)).filter(Boolean);
                                const evTagIds = eventTags[ev.id] || [];
                                const evTagList = evTagIds.map(tid => allTags.find(t => t.id === tid)).filter(Boolean) as EventTagRow[];
                                return (
                                  <SortableEventRow key={ev.id} id={ev.id}>
                                    <div className="group/event flex items-start gap-3 py-2 px-3 rounded-lg hover:bg-muted/40 transition-colors -mx-1 cursor-pointer" onDoubleClick={() => openEditEvent(ev)}>
                                      {/* Bulk-shift checkbox */}
                                      {(showBulkShift || bulkEditMode) && (
                                        <div className="shrink-0 pt-1">
                                          <Checkbox checked={selectedEvents.has(ev.id)} onCheckedChange={() => toggleEventSelection(ev.id)} />
                                        </div>
                                      )}
                                      {/* Time */}
                                      <div className="shrink-0 w-[70px] pt-0.5">
                                        {ev.start_time ? (
                                          <span className="text-[11px] font-mono text-muted-foreground">
                                            {fmt12(ev.start_time)}
                                            {ev.end_time ? <span className="text-muted-foreground/60">–{fmt12(ev.end_time)}</span> : ""}
                                          </span>
                                        ) : (
                                          <span className="text-[11px] text-muted-foreground/40">—</span>
                                        )}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-sm font-medium text-foreground">{ev.title}</span>
                                          {ev.client_editable === false && (
                                            <span className="text-[9px] inline-flex items-center gap-0.5 text-muted-foreground bg-muted px-1.5 py-px rounded-full" title="Locked"><Lock className="w-2.5 h-2.5" /></span>
                                          )}
                                          {ev.client_visible === false && (
                                            <span className="text-[9px] inline-flex items-center gap-0.5 text-muted-foreground bg-muted px-1.5 py-px rounded-full" title="Hidden from client"><EyeOff className="w-2.5 h-2.5" /></span>
                                          )}
                                          {evVendorNames.map((vn, i) => (
                                            <span key={i} className="inline-flex items-center gap-1 text-[10px] font-medium text-accent bg-accent/10 px-1.5 py-0.5 rounded-full">
                                              <User className="w-2.5 h-2.5" />
                                              {vn}
                                            </span>
                                          ))}
                                        </div>
                                        {ev.location_name && (
                                          <p className="text-[10px] text-muted-foreground flex items-center gap-0.5 mt-0.5"><MapPin className="w-2.5 h-2.5" /> {ev.location_name}</p>
                                        )}
                                        {ev.description && <div className="text-[11px] text-muted-foreground mt-0.5 blog-prose" dangerouslySetInnerHTML={{ __html: sanitizeHtml(ev.description) }} />}
                                        {ev.file_url && (
                                          <div className="flex items-center gap-2 mt-1">
                                            <a href={ev.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10px] text-primary hover:underline bg-primary/5 px-1.5 py-0.5 rounded">
                                              <Paperclip className="w-2.5 h-2.5" />
                                              {ev.file_name || "Attached file"}
                                            </a>
                                            <button onClick={() => removeFileAttachment(ev.id)} className="text-muted-foreground hover:text-destructive">
                                              <X className="w-3 h-3" />
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                      {/* Labels — far right, color-coded */}
                                      {evTagList.length > 0 && (
                                        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end max-w-[180px]">
                                          {evTagList.map(tag => (
                                            <span key={tag.id} className="inline-flex items-center gap-0.5 text-[9px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: tag.color + "20", color: tag.color, borderWidth: 1, borderColor: tag.color + "30" }}>
                                              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
                                              {tag.name}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      {/* Actions */}
                                      <div className="flex items-center gap-0.5 shrink-0">
                                        <EventCommentsPopover eventId={ev.id} blockId={block.id} tripId={tripId} orgId={orgId} authorRole="admin" />
                                        <button onClick={() => toggleEventLock(ev)} className={`transition-colors p-1 rounded-md hover:bg-accent/10 ${ev.client_editable === false ? "text-amber-600" : "text-muted-foreground hover:text-accent"}`} title={ev.client_editable === false ? "Unlock event" : "Lock event"}>
                                          {ev.client_editable === false ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                        </button>
                                        <button onClick={() => setRemindersFor({ eventId: ev.id, blockId: block.id, title: ev.title })} className="text-muted-foreground hover:text-accent transition-colors p-1 rounded-md hover:bg-accent/10" title="Reminders">
                                          <Bell className="w-3 h-3" />
                                        </button>
                                        <div className="flex items-center gap-0.5 opacity-0 group-hover/event:opacity-100 transition-opacity">
                                          <label className="text-muted-foreground hover:text-accent transition-colors p-1 rounded-md hover:bg-accent/10 cursor-pointer" title="Attach file">
                                            <Paperclip className="w-3 h-3" />
                                            <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileUpload(ev.id, f); e.target.value = ""; }} />
                                          </label>
                                          <button onClick={() => openEditEvent(ev)} className="text-muted-foreground hover:text-accent transition-colors p-1 rounded-md hover:bg-accent/10">
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                          <button onClick={() => deleteEvent(ev.id)} className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded-md hover:bg-destructive/10">
                                            <Trash2 className="w-3 h-3" />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                    {renderInlineEditForm(ev)}
                                  </SortableEventRow>
                                );
                              })}
                            </div>
                          </SortableContext>
                        </DndContext>
                      )}

                      {/* Add Event */}
                      <div className="ml-[52px] mt-1">
                        <button
                          onClick={() => openAddEvent(block.id)}
                          className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-accent transition-colors py-1.5 px-2 rounded-md hover:bg-accent/5"
                        >
                          <Plus className="w-3 h-3" /> Add Event
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Block Dialog */}
      <Dialog open={showBlockForm} onOpenChange={(open) => { if (!open) { setShowBlockForm(false); setEditingBlock(null); resetBlockForm(); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">{editingBlock ? "Edit Time Block" : "Add Time Block"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveBlock} className="space-y-3">
            <Input placeholder="Block name (e.g. Pre Ceremony) *" required value={blockForm.title} onChange={(e) => setBlockForm({ ...blockForm, title: e.target.value })} />
            <div className={`grid ${isMultiDay ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
              {isMultiDay && (
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">Date</label>
                  <Input type="date" value={blockForm.item_date} min={tripStartDate || undefined} max={tripEndDate || undefined} onChange={(e) => setBlockForm({ ...blockForm, item_date: e.target.value })} />
                </div>
              )}
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Start Time</label>
                <Input type="time" value={blockForm.start_time} onChange={(e) => setBlockForm({ ...blockForm, start_time: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
                <Input type="time" value={blockForm.end_time} onChange={(e) => setBlockForm({ ...blockForm, end_time: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Location (Venue)</label>
              {!creatingLocationVendor ? (
                <>
                  <Select value={blockForm.location_vendor_id} onValueChange={(v) => {
                    if (v === "__create_new__") {
                      setCreatingLocationVendor(true);
                      return;
                    }
                    const vid = v === "none" ? "" : v;
                    if (vid) {
                      const loc = locationVendors.find(lv => lv.id === vid);
                      setBlockForm({ ...blockForm, location_vendor_id: vid, location_name: loc?.name || "" });
                    } else {
                      setBlockForm({ ...blockForm, location_vendor_id: "" });
                    }
                  }}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select venue (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No venue selected</SelectItem>
                      <SelectItem value="__create_new__" className="text-accent font-medium">
                        <span className="flex items-center gap-1.5"><PlusCircle className="w-3.5 h-3.5" /> Create New Venue</span>
                      </SelectItem>
                      {locationVendors.map(v => (
                        <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {!blockForm.location_vendor_id && (
                    <Input className="mt-2" placeholder="Or type a location name" value={blockForm.location_name} onChange={(e) => setBlockForm({ ...blockForm, location_name: e.target.value })} />
                  )}
                </>
              ) : (
                <div className="space-y-2 p-3 border border-accent/30 rounded-lg bg-accent/5">
                  <p className="text-xs font-medium text-accent flex items-center gap-1.5 mb-2">
                    <PlusCircle className="w-3.5 h-3.5" /> New Venue
                  </p>
                  <Input placeholder="Venue name *" value={newLocationVendor.name} onChange={(e) => setNewLocationVendor({ ...newLocationVendor, name: e.target.value })} />
                  <Input placeholder="Category (optional)" value={newLocationVendor.category} onChange={(e) => setNewLocationVendor({ ...newLocationVendor, category: e.target.value })} />
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={createAndSelectLocationVendor} disabled={savingNewVendor} className="gap-1">
                      {savingNewVendor ? "Creating…" : "Create & Select"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setCreatingLocationVendor(false); setNewLocationVendor({ name: "", category: "" }); }}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editingBlock ? "Save Changes" : "Add Block"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Event Dialog */}
      <Dialog open={!!showEventForm && !inlineEditEventId} onOpenChange={(open) => { if (!open) { setShowEventForm(null); setEditingEvent(null); resetEventForm(); } }}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">{editingEvent ? "Edit Event" : "Add Event"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEvent} className="space-y-3">
            <Input placeholder="Event title (e.g. Photographer Arrives) *" required value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} />
            {(() => {
              const currentBlock = blocks.find(b => b.id === showEventForm);
              const blockStart = currentBlock?.start_time?.slice(0, 5) || null;
              const blockEnd = currentBlock?.end_time?.slice(0, 5) || null;

              // Generate time options in 1-min increments within block range
              const timeOptions: string[] = [];
              if (blockStart && blockEnd) {
                const [sh, sm] = blockStart.split(":").map(Number);
                const [eh, em] = blockEnd.split(":").map(Number);
                const startMin = sh * 60 + sm;
                const endMin = eh * 60 + em;
                for (let m = startMin; m <= endMin; m += 1) {
                  const hh = String(Math.floor(m / 60)).padStart(2, "0");
                  const mm = String(m % 60).padStart(2, "0");
                  timeOptions.push(`${hh}:${mm}`);
                }
              }

              const formatTime12 = (t: string) => {
                const [h, m] = t.split(":").map(Number);
                const ampm = h >= 12 ? "PM" : "AM";
                const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
                return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
              };

              return (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">
                      Start Time {blockStart && blockEnd ? `(${formatTime12(blockStart)} – ${formatTime12(blockEnd)})` : ""}
                    </label>
                    {timeOptions.length > 0 ? (
                      <Select value={eventForm.start_time} onValueChange={(v) => setEventForm({ ...eventForm, start_time: v === "none" ? "" : v })}>
                        <SelectTrigger>
                          <SelectValue placeholder="Start" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No time</SelectItem>
                          {timeOptions.map(t => (
                            <SelectItem key={t} value={t}>{formatTime12(t)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input type="time" value={eventForm.start_time} onChange={(e) => setEventForm({ ...eventForm, start_time: e.target.value })} />
                    )}
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">End Time</label>
                    {timeOptions.length > 0 ? (
                      <Select value={eventForm.end_time} onValueChange={(v) => setEventForm({ ...eventForm, end_time: v === "none" ? "" : v })}>
                        <SelectTrigger>
                          <SelectValue placeholder="End" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No time</SelectItem>
                          {timeOptions.filter(t => !eventForm.start_time || t >= eventForm.start_time).map(t => (
                            <SelectItem key={t} value={t}>{formatTime12(t)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input type="time" value={eventForm.end_time} onChange={(e) => setEventForm({ ...eventForm, end_time: e.target.value })} />
                    )}
                  </div>
                </div>
              );
            })()}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Companies</label>
              {/* Assigned vendor pills */}
              {eventForm.vendor_ids.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {eventForm.vendor_ids.map(vid => {
                    const v = allVendors.find(x => x.id === vid);
                    return (
                      <span key={vid} className="inline-flex items-center gap-1 text-[11px] font-medium text-accent bg-accent/10 px-2 py-0.5 rounded-full border border-accent/20">
                        <User className="w-2.5 h-2.5" />
                        {v?.name || "Unknown"}
                        <button type="button" onClick={() => setEventForm(prev => ({ ...prev, vendor_ids: prev.vendor_ids.filter(id => id !== vid) }))} className="text-muted-foreground hover:text-destructive ml-0.5">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
              {!creatingServiceVendor ? (
                <Select value="" onValueChange={(v) => {
                  if (v === "__create_new__") {
                    setCreatingServiceVendor(true);
                    return;
                  }
                  if (v && v !== "none" && !eventForm.vendor_ids.includes(v)) {
                    const sv = allVendors.find(s => s.id === v);
                    setEventForm(prev => ({
                      ...prev,
                      vendor_ids: [...prev.vendor_ids, v],
                      title: prev.title || (prev.vendor_ids.length === 0 ? sv?.name || "" : prev.title),
                    }));
                  }
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Add company (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    <SelectItem value="__create_new__" className="text-accent font-medium">
                      <span className="flex items-center gap-1.5"><PlusCircle className="w-3.5 h-3.5" /> Create New Company</span>
                    </SelectItem>
                    {allVendors.filter(v => !eventForm.vendor_ids.includes(v.id)).map(v => (
                      <SelectItem key={v.id} value={v.id}>{v.name}{v.category ? ` (${v.category})` : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="space-y-2 p-3 border border-accent/30 rounded-lg bg-accent/5">
                  <p className="text-xs font-medium text-accent flex items-center gap-1.5 mb-2">
                    <PlusCircle className="w-3.5 h-3.5" /> New Service Company
                  </p>
                  <Input placeholder="Company name *" value={newServiceVendor.name} onChange={(e) => setNewServiceVendor({ ...newServiceVendor, name: e.target.value })} />
                  <Input placeholder="Category (optional)" value={newServiceVendor.category} onChange={(e) => setNewServiceVendor({ ...newServiceVendor, category: e.target.value })} />
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={createAndSelectServiceVendor} disabled={savingNewVendor} className="gap-1">
                      {savingNewVendor ? "Creating…" : "Create & Select"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => { setCreatingServiceVendor(false); setNewServiceVendor({ name: "", category: "" }); }}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Description</label>
              <RichTextEditor content={eventForm.description} onChange={(html) => setEventForm({ ...eventForm, description: html })} placeholder="Description…" compact />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Client visibility</label>
                <button
                  type="button"
                  onClick={() => setEventForm({ ...eventForm, client_visible: !eventForm.client_visible })}
                  className={`h-10 w-full rounded-md border text-sm flex items-center justify-center gap-2 transition-colors ${eventForm.client_visible ? "bg-primary/10 border-primary text-primary" : "bg-muted border-border text-muted-foreground"}`}
                >
                  {eventForm.client_visible ? <><Eye className="w-4 h-4" /> Visible to client</> : <><EyeOff className="w-4 h-4" /> Hidden from client</>}
                </button>
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Lock</label>
                <button
                  type="button"
                  onClick={() => setEventForm({ ...eventForm, client_editable: !eventForm.client_editable })}
                  className={`h-10 w-full rounded-md border text-sm flex items-center justify-center gap-2 transition-colors ${eventForm.client_editable ? "bg-muted border-border text-muted-foreground" : "bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-400"}`}
                >
                  {eventForm.client_editable ? <><Unlock className="w-4 h-4" /> Unlocked</> : <><Lock className="w-4 h-4" /> Locked</>}
                </button>
              </div>
            </div>
            
            {/* Location */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1"><MapPin className="w-3 h-3" /> Location</label>
              <Input placeholder="e.g. Grand Ballroom, 123 Main St" value={eventForm.location_name} onChange={(e) => setEventForm({ ...eventForm, location_name: e.target.value })} />
            </div>

            {/* Date (for multi-day or overnight events) */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1"><Clock className="w-3 h-3" /> Date (if different from block)</label>
              <Input type="date" value={eventForm.item_date} onChange={(e) => setEventForm({ ...eventForm, item_date: e.target.value })} />
            </div>

            {/* Cost & Confirmation */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Cost ($)</label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={eventForm.cost} onChange={(e) => setEventForm({ ...eventForm, cost: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Confirmation #</label>
                <Input placeholder="Booking ref" value={eventForm.confirmation_number} onChange={(e) => setEventForm({ ...eventForm, confirmation_number: e.target.value })} />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1"><StickyNote className="w-3 h-3" /> Internal Notes</label>
              <RichTextEditor content={eventForm.notes} onChange={(html) => setEventForm({ ...eventForm, notes: html })} placeholder="Private notes for your team…" compact />
            </div>

            {/* Labels */}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1"><Tag className="w-3 h-3" /> Labels</label>
              <ItineraryLabelPicker
                orgId={orgId}
                selectedIds={eventForm.tag_ids}
                onChange={(ids) => setEventForm(prev => ({ ...prev, tag_ids: ids }))}
                labels={allTags}
                groups={labelGroups}
                onRefresh={refreshLabels}
              />
            </div>

            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editingEvent ? "Save Changes" : "Add Event"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Templates Dialog */}
      <Dialog open={showTemplateDialog} onOpenChange={setShowTemplateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Itinerary Planner Templates</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No templates saved yet.</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {templates.map((t: any) => (
                  <div key={t.id} className="flex items-center justify-between p-3 border border-border rounded-lg hover:bg-muted/30">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{t.name}</p>
                      {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                      <p className="text-[10px] text-muted-foreground mt-1">{(t.template_data || []).length} blocks</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button size="sm" variant="outline" onClick={() => applyTemplate(t)} className="gap-1 text-xs">
                        <FolderOpen className="w-3 h-3" /> Apply
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => deleteTemplate(t.id)} className="text-destructive hover:text-destructive">
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {blocks.length > 0 && (
              <div className="border-t border-border pt-4">
                {showSaveTemplate ? (
                  <div className="space-y-2">
                    <Input placeholder="Template name *" value={templateName} onChange={(e) => setTemplateName(e.target.value)} />
                    <Input placeholder="Description (optional)" value={templateDesc} onChange={(e) => setTemplateDesc(e.target.value)} />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={saveAsTemplate} className="gap-1">
                        <Save className="w-3 h-3" /> Save Template
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setShowSaveTemplate(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setShowSaveTemplate(true)} className="gap-1.5 w-full">
                    <Save className="w-3.5 h-3.5" /> Save Current as Template
                  </Button>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Reminders Dialog */}
      {remindersFor && (
        <EventRemindersDialog
          open={!!remindersFor}
          onOpenChange={(o) => { if (!o) setRemindersFor(null); }}
          tripId={tripId}
          orgId={orgId}
          eventId={remindersFor.eventId}
          blockId={remindersFor.blockId}
          eventTitle={remindersFor.title}
        />
      )}

      {/* Cascade Shift Dialog */}
      <Dialog open={!!cascadePrompt} onOpenChange={(o) => { if (!o) setCascadePrompt(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Shift Other Events?</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <p className="text-xs text-muted-foreground">
              You moved <span className="font-medium text-foreground">"{cascadePrompt?.title}"</span> by{" "}
              <span className="font-medium text-foreground">
                {Math.abs(cascadePrompt?.deltaMin || 0)} min {(cascadePrompt?.deltaMin || 0) > 0 ? "later" : "earlier"}
              </span>. How should other events in this block adjust?
            </p>
            <div className="grid grid-cols-1 gap-2">
              <Button variant="outline" className="justify-start" onClick={() => applyCascade("after")}>
                <Timer className="w-4 h-4 mr-2" /> Shift events after this one
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => applyCascade("before")}>
                <Timer className="w-4 h-4 mr-2 rotate-180" /> Shift events before this one
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => applyCascade("all")}>
                <Layers className="w-4 h-4 mr-2" /> Shift all other events
              </Button>
              <Button variant="ghost" className="justify-start" onClick={() => applyCascade("none")}>
                <X className="w-4 h-4 mr-2" /> Only this event
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Floating Bulk Edit Action Bar */}
      {bulkEditMode && selectedEvents.size > 0 && (
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] sm:bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1rem)] sm:w-auto sm:max-w-[calc(100vw-2rem)] rounded-xl border bg-card shadow-lg px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:mr-auto">
            <CheckSquare className="w-4 h-4 text-primary shrink-0" />
            <span className="text-sm font-medium whitespace-nowrap">{selectedEvents.size} event{selectedEvents.size === 1 ? "" : "s"} selected</span>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2">
            <Popover open={bulkLabelOpen} onOpenChange={setBulkLabelOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline" disabled={bulkBusy} className="gap-1.5 text-xs justify-center">
                  <Tag className="w-3.5 h-3.5" /> Apply Label
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-2" align="center" side="top">
                <Input placeholder="Search labels…" value={bulkLabelSearch} onChange={(e) => setBulkLabelSearch(e.target.value)} className="h-8 text-xs mb-2" />
                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {allTags.filter(t => t.name.toLowerCase().includes(bulkLabelSearch.toLowerCase())).map(tag => (
                    <button key={tag.id} onClick={() => bulkApplyLabel(tag.id)} disabled={bulkBusy} className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors text-left hover:bg-muted disabled:opacity-50">
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tag.color || "#6b7280" }} />
                      <span className="truncate flex-1">{tag.name}</span>
                    </button>
                  ))}
                  {allTags.length === 0 && <p className="text-xs text-muted-foreground text-center py-2">No labels yet</p>}
                </div>
              </PopoverContent>
            </Popover>
            <Select onValueChange={(v) => bulkSetStatus(v)}>
              <SelectTrigger className="h-9 text-xs w-full sm:w-[130px]"><SelectValue placeholder="Set Status" /></SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(s => (<SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" disabled={bulkBusy} className="gap-1.5 text-xs justify-center" onClick={() => setShowBulkShift(true)}>
              <Timer className="w-3.5 h-3.5" /> Shift Times
            </Button>
            <Button size="sm" variant="outline" disabled={bulkBusy} className="gap-1.5 text-xs justify-center text-destructive hover:text-destructive hover:bg-destructive/10" onClick={bulkDeleteEvents}>
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>
            <Button size="sm" variant="ghost" className="gap-1.5 text-xs justify-center" onClick={() => { setSelectedEvents(new Set()); setSelectedBlocks(new Set()); }}>
              <X className="w-3.5 h-3.5" /> Clear
            </Button>
          </div>
        </div>
      )}

      {/* Bulk Time-Shift Dialog */}
      <Dialog open={showBulkShift} onOpenChange={(open) => { setShowBulkShift(open); if (!open) { setSelectedEvents(new Set()); setSelectedBlocks(new Set()); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Bulk Time Shift</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">Select blocks and events below using the checkboxes, then shift their times.</p>
            <div className="space-y-2 max-h-[250px] overflow-y-auto">
              {blocks.map(block => {
                const blockEvts = events[block.id] || [];
                return (
                  <div key={block.id} className="space-y-1">
                    <label className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/30 cursor-pointer">
                      <Checkbox checked={selectedBlocks.has(block.id)} onCheckedChange={() => toggleBlockSelection(block.id)} />
                      <span className="text-sm font-medium">{block.title === "__default__" ? `${tripName || "Event"} Timeline` : block.title}</span>
                      {block.start_time && <span className="text-[10px] text-muted-foreground">{fmt12(block.start_time)}</span>}
                    </label>
                    {blockEvts.map(ev => (
                      <label key={ev.id} className="flex items-center gap-2 pl-8 py-1 rounded hover:bg-muted/20 cursor-pointer">
                        <Checkbox checked={selectedEvents.has(ev.id)} onCheckedChange={() => toggleEventSelection(ev.id)} />
                        <span className="text-xs">{ev.title}</span>
                        {ev.start_time && <span className="text-[10px] text-muted-foreground">{fmt12(ev.start_time)}</span>}
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <Select value={shiftDirection} onValueChange={(v) => setShiftDirection(v as "forward" | "backward")}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="forward">Forward</SelectItem>
                  <SelectItem value="backward">Backward</SelectItem>
                </SelectContent>
              </Select>
              <Input type="number" min={1} placeholder="Minutes" value={shiftMinutes || ""} onChange={(e) => setShiftMinutes(parseInt(e.target.value) || 0)} className="w-24" />
              <span className="text-xs text-muted-foreground">minutes</span>
            </div>
            <Button onClick={applyBulkShift} disabled={saving || (selectedEvents.size + selectedBlocks.size === 0)} className="w-full gap-1.5">
              <Timer className="w-4 h-4" /> Shift {selectedBlocks.size + selectedEvents.size} Items
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Vendor-Specific PDF Dialog */}
      <Dialog open={showVendorPdf} onOpenChange={setShowVendorPdf}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Company-Specific Itinerary</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">Generate a filtered itinerary showing only events relevant to a specific company.</p>
            <Select value={pdfVendorId} onValueChange={setPdfVendorId}>
              <SelectTrigger>
                <SelectValue placeholder="Select vendor" />
              </SelectTrigger>
              <SelectContent>
                {usedVendors.map(v => (
                  <SelectItem key={v.id} value={v.id}>{v.name}{v.category ? ` (${v.category})` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={generateVendorPdf} disabled={generatingPdf || !pdfVendorId} className="w-full gap-1.5">
              <FileText className="w-4 h-4" /> {generatingPdf ? "Generating…" : "Generate & Print"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Switch to Blocks dialog */}
      <Dialog open={showSwitchToBlocksDialog} onOpenChange={setShowSwitchToBlocksDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">Switch to Blocks</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              All timeline events will be moved into a new block. What should the block be called?
            </p>
            <Input
              placeholder="e.g. Reception, Ceremony…"
              value={switchBlockName}
              onChange={(e) => setSwitchBlockName(e.target.value)}
              autoFocus
            />
            <Button
              onClick={() => switchToBlocks(switchBlockName)}
              disabled={switching || !switchBlockName.trim()}
              className="w-full"
            >
              {switching ? "Converting…" : "Convert to Blocks"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* CSV Import Dialog */}
      <Dialog open={showCsvImport} onOpenChange={(v) => { setShowCsvImport(v); if (!v) resetCsvImport(); }}>
        <DialogContent className="sm:max-w-3xl p-0 flex flex-col max-h-[90vh] gap-0">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle className="font-serif">Import Itinerary from CSV</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {csvStep === "upload" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Upload a CSV file or paste your CSV/spreadsheet data below. Supported columns: Title, Start Time, End Time, Description, Notes, Cost, Confirmation #, Company Name.</p>
                <div className="border-2 border-dashed border-border rounded-xl p-6 text-center">
                  <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                  <Button variant="outline" onClick={() => csvFileRef.current?.click()} className="gap-2">
                    <Upload className="w-4 h-4" /> Choose CSV File
                  </Button>
                  <input ref={csvFileRef} type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={handleCsvFile} />
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">Or paste</span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <Textarea
                  value={csvPasteText}
                  onChange={(e) => setCsvPasteText(e.target.value)}
                  placeholder={"Paste CSV here (including header row)\nTitle,Start Time,End Time,...\nCeremony,14:00,14:30,..."}
                  className="font-mono text-xs min-h-[140px]"
                />
                <Button
                  className="w-full"
                  disabled={!csvPasteText.trim()}
                  onClick={() => parseCsvText(csvPasteText)}
                >
                  Parse pasted data
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full gap-2"
                  onClick={() => {
                    const sample = [
                      "Title,Date,Start Time,End Time,Description,Notes,Cost,Confirmation #,Company Name,Tags",
                      "Ceremony,2025-06-14,14:00,14:30,Main ceremony in the garden,Arrive 30 min early,0,,Garden Venue,ceremony;outdoor",
                      "Cocktail Hour,2025-06-14,14:30,15:30,Drinks and appetizers on the terrace,,1500,CONF-1234,Bartending Co,reception",
                      "Reception,2025-06-14,18:00,23:00,Dinner and dancing,Cake cut at 9pm,5000,DJ-9876,DJ Company,reception;dancing",
                    ].join("\n");
                    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "itinerary-example.csv";
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="w-4 h-4" /> Download example CSV
                </Button>
                <div className="rounded-lg bg-muted/50 p-3">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Example CSV format:</p>
                  <pre className="text-[11px] text-muted-foreground overflow-x-auto">Title,Start Time,End Time,Description,Company Name{"\n"}Ceremony,14:00,14:30,Main ceremony,Venue Name{"\n"}Cocktail Hour,14:30,15:30,Drinks and appetizers,{"\n"}Reception,18:00,23:00,Dinner and dancing,DJ Company</pre>
                </div>
              </div>
            )}

            {csvStep === "map" && (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Found {csvRows.length} rows. Map your CSV columns:</p>
                <div className="space-y-2.5">
                  {CSV_FIELDS.map(f => (
                    <div key={f.key} className="flex items-center gap-3">
                      <span className="text-sm font-medium min-w-[110px]">{f.label}{f.required && <span className="text-destructive ml-0.5">*</span>}</span>
                      <select
                        value={csvMappings[f.key] || ""}
                        onChange={(e) => setCsvMappings(prev => ({ ...prev, [f.key]: e.target.value }))}
                        className="flex-1 px-3 py-1.5 border border-input rounded-md text-sm bg-background"
                      >
                        <option value="">— skip —</option>
                        {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Company names will be matched to your existing companies. Unmatched companies will be skipped.</p>
                <div className="sticky bottom-0 -mx-6 px-6 py-3 bg-background border-t border-border">
                  <Button className="w-full" onClick={handleCsvImport} disabled={!csvMappings.title}>
                    Import {csvRows.length} Events
                  </Button>
                </div>
              </div>
            )}

            {csvStep === "review-tags" && (
              <div className="space-y-3">
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3">
                  <p className="text-sm font-medium text-foreground">
                    {csvUnknownTags.length} unrecognized tag{csvUnknownTags.length === 1 ? "" : "s"} found
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Set a name, group, and color for each. They'll be created and applied to your imported events.
                  </p>
                </div>
                <div className="space-y-3 pr-1">
                  {csvUnknownTags.map((t, idx) => (
                    <div key={idx} className="rounded-lg border border-border p-3 space-y-2 bg-muted/30">
                      <p className="text-[11px] text-muted-foreground">From CSV: <span className="font-mono text-foreground">{t.original}</span></p>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Tag Name</label>
                          <Input
                            value={t.name}
                            onChange={(e) => setCsvUnknownTags(prev => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))}
                            className="h-8 text-sm mt-0.5"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-medium text-muted-foreground">Group</label>
                          <select
                            value={t.group_id || (t.new_group_name ? "__new__" : "")}
                            onChange={(e) => {
                              const v = e.target.value;
                              setCsvUnknownTags(prev => prev.map((x, i) => i === idx ? {
                                ...x,
                                group_id: v === "__new__" || v === "" ? null : v,
                                new_group_name: v === "__new__" ? (x.new_group_name || " ") : "",
                              } : x));
                            }}
                            className="w-full h-8 px-2 mt-0.5 border border-input rounded-md text-sm bg-background"
                          >
                            <option value="">— No group —</option>
                            {labelGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                            <option value="__new__">+ Create new group…</option>
                          </select>
                        </div>
                      </div>
                      {!t.group_id && t.new_group_name !== "" && (
                        <Input
                          placeholder="New group name"
                          value={t.new_group_name.trim() === "" ? "" : t.new_group_name}
                          onChange={(e) => setCsvUnknownTags(prev => prev.map((x, i) => i === idx ? { ...x, new_group_name: e.target.value || " " } : x))}
                          className="h-8 text-sm"
                        />
                      )}
                      <div>
                        <label className="text-[11px] font-medium text-muted-foreground">Color</label>
                        <div className="flex gap-1.5 mt-1 flex-wrap">
                          {TAG_COLOR_PRESETS.map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setCsvUnknownTags(prev => prev.map((x, i) => i === idx ? { ...x, color: c } : x))}
                              className={`w-6 h-6 rounded-full transition-all ${t.color === c ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : "hover:scale-110"}`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                          <input
                            type="color"
                            value={t.color}
                            onChange={(e) => setCsvUnknownTags(prev => prev.map((x, i) => i === idx ? { ...x, color: e.target.value } : x))}
                            className="w-6 h-6 rounded cursor-pointer border border-border"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="sticky bottom-0 -mx-6 px-6 py-3 bg-background border-t border-border flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setCsvStep("map")}>Back</Button>
                  <Button
                    className="flex-1"
                    onClick={handleCreateUnknownTagsAndImport}
                    disabled={csvUnknownTags.some(t => !t.name.trim())}
                  >
                    Create {csvUnknownTags.length} tag{csvUnknownTags.length === 1 ? "" : "s"} & import
                  </Button>
                </div>
              </div>
            )}

            {csvStep === "importing" && (
              <div className="text-center py-8">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Importing events…</p>
              </div>
            )}

            {csvStep === "done" && (
              <div className="text-center py-6 space-y-3">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                  <CheckSquare className="w-6 h-6 text-primary" />
                </div>
                <p className="text-lg font-semibold">{csvImportCount} events imported!</p>
                <Button className="w-full" onClick={() => { setShowCsvImport(false); resetCsvImport(); }}>Done</Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default ItineraryBlocksSection;
