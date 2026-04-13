import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft, Save, Trash2, RotateCw, Loader2, Grid3X3,
  Circle, Square, RectangleHorizontal, Armchair, Music, UtensilsCrossed,
  Wine, Theater, Sofa, ZoomIn, ZoomOut, Eye, EyeOff, Camera, Lightbulb, Rows3,
  Triangle, Minus, TreePine, Flower2, Shrub, TreeDeciduous, Bath, Copy, Cake, Ruler, DoorOpen, PanelTop, PersonStanding,
  Upload, Settings2, Download, Users, ChevronDown, ChevronRight, Plus,
  Pen, MousePointer, BookmarkPlus, Type, Wand2, Search, AlertTriangle, Star,
  ChevronLeft, Zap,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Slider } from "@/components/ui/slider";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import QuoTopUpModal from "@/components/admin/QuoTopUpModal";
import {
  DndContext, DragOverlay, useDraggable, useDroppable,
  PointerSensor, useSensor, useSensors,
  type DragStartEvent, type DragEndEvent,
} from "@dnd-kit/core";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import eqLogo from "@/assets/logo-dark-long.png";

/* ─── Draggable Guest Card (admin builder) ─── */
const AdminDraggableGuest = ({ guest, catColor }: { guest: { id: string; name: string; category: string; custom_fields: Record<string, string>; notes: string | null }; catColor: string }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `guest-${guest.id}`,
    data: { type: "guest", guest },
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border/60 bg-background cursor-grab active:cursor-grabbing transition-all ${isDragging ? "opacity-30 scale-95" : "hover:border-accent/50 hover:bg-accent/5"}`}
    >
      <div className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[8px] font-bold shrink-0" style={{ backgroundColor: catColor }}>
        {guest.name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2)}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-foreground truncate">{guest.name}</p>
        <p className="text-[9px] text-muted-foreground">{guest.category}</p>
      </div>
      {guest.custom_fields?.["Meal Choice"] && <UtensilsCrossed className="w-3 h-3 text-emerald-500 shrink-0" />}
      {guest.notes && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
      {guest.category === "VIP" && <Star className="w-3 h-3 text-purple-500 shrink-0" />}
    </div>
  );
};

/* ─── Droppable Seat Overlay (HTML over SVG) ─── */
const AdminDroppableSeatOverlay = ({
  seatId, style, occupied, tableId, seatIdx, guestName,
}: {
  seatId: string; style: React.CSSProperties; occupied?: boolean; tableId?: string; seatIdx?: number; guestName?: string;
}) => {
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: seatId });
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: `seated-${seatId}`,
    disabled: !occupied,
    data: { type: "seated-guest", tableId, seatIdx, guestName },
  });
  const ref = useCallback(
    (node: HTMLDivElement | null) => { setDropRef(node); setDragRef(node); },
    [setDropRef, setDragRef],
  );
  return (
    <div
      ref={ref}
      style={{ ...style, opacity: isDragging ? 0.4 : 1 }}
      className={`absolute rounded-full transition-all ${occupied ? "cursor-grab pointer-events-auto" : "pointer-events-auto"} ${isOver ? "ring-2 ring-primary bg-primary/20" : ""}`}
      {...(occupied ? { ...attributes, ...listeners } : {})}
    />
  );
};

/* ─── Unseat Drop Zone (wraps the entire guests tab) ─── */
const AdminUnseatZone = ({ children }: { children: React.ReactNode }) => {
  const { setNodeRef, isOver } = useDroppable({ id: "unseat-zone" });
  return (
    <div ref={setNodeRef} className={`flex-1 min-h-0 flex flex-col transition-colors ${isOver ? "bg-destructive/5" : ""}`}>
      {children}
    </div>
  );
};

/* ─── Guest Seat Flags ─── */
type SeatFlag = "child" | "wheelchair" | "dietary" | "vip" | "plusone";
const SEAT_FLAGS: { key: SeatFlag; label: string; emoji: string; color: string }[] = [
  { key: "child", label: "Child", emoji: "👶", color: "#f59e0b" },
  { key: "wheelchair", label: "Wheelchair", emoji: "♿", color: "#3b82f6" },
  { key: "dietary", label: "Dietary", emoji: "🍽️", color: "#10b981" },
  { key: "vip", label: "VIP", emoji: "⭐", color: "#8b5cf6" },
  { key: "plusone", label: "+1", emoji: "👥", color: "#ec4899" },
];

/* ─── Numeric Input that allows clearing ─── */
const NumericInput = ({ value, onChange, min, max, step, className }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string;
}) => {
  const [local, setLocal] = useState(String(value));
  useEffect(() => { setLocal(String(value)); }, [value]);
  const commit = () => {
    const n = parseFloat(local);
    if (isNaN(n)) { setLocal(String(value)); return; }
    const clamped = Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
    onChange(clamped);
    setLocal(String(clamped));
  };
  return (
    <Input
      className={className || "h-8 text-sm"}
      type="number"
      min={min}
      max={max}
      step={step}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
    />
  );
};

/* ─── Types ─── */
interface TableItem {
  id: string;
  label: string;
  x: number;
  y: number;
  shape: "round" | "rect" | "highboy" | "triangle" | "ceremony-chairs" | "polygon";
  radius?: number;
  w?: number;
  h?: number;
  seats: number;
  rotation: number;
  color: string;
  category: string;
  headLeft?: boolean;
  headRight?: boolean;
  chairRows?: number;
  chairCols?: number;
  curvature?: number; // 0 = flat, 1 = max arc
  seatNames?: Record<number, string>;
  seatFlags?: Record<number, SeatFlag[]>; // per-seat attribute flags
  sideTop?: boolean;
  sideBottom?: boolean;
  sideLeft?: boolean;
  sideRight?: boolean;
  points?: { x: number; y: number }[]; // polygon vertices (relative to x,y)
  fillColor?: string;
  strokeColor?: string;
  tableTags?: string[]; // guest categories assigned to this table (e.g. ["VIP","Family"])
}

interface TextLabel {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  rotation: number;
}

interface SeatingPlanBuilderProps {
  plan: { id: string; name: string; canvas_data: any; width: number; height: number; trip_id?: string };
  onClose: () => void;
  onSave: (canvasData: any) => Promise<void>;
}

/* ─── Constants ─── */
const TABLE_COLORS = [
  "hsl(var(--accent))",
  "#4f6d7a",
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
];

const ASSET_CATEGORIES = [
  {
    label: "Tables",
    items: [
      { key: "round", label: "Round Table", shape: "round" as const, radius: 30, seats: 8, icon: Circle },
      { key: "rect", label: "Rect Table", shape: "rect" as const, w: 72, h: 30, seats: 6, icon: RectangleHorizontal },
      { key: "cake-table", label: "Cake Table", shape: "round" as const, radius: 20, seats: 0, icon: Cake },
      { key: "highboy-sq", label: "Square High-top", shape: "highboy" as const, radius: 15, seats: 0, icon: Square, isSquare: true },
      { key: "highboy-ci", label: "Circle High-top", shape: "highboy" as const, radius: 15, seats: 0, icon: Circle },
    ],
  },
  {
    label: "Seating",
    items: [
      { key: "chair", label: "Chair", shape: "rect" as const, w: 18, h: 18, seats: 0, icon: Armchair },
      { key: "single-chair", label: "Single Chair", shape: "rect" as const, w: 18, h: 18, seats: 1, icon: Armchair },
      { key: "ceremony-chairs", label: "Ceremony Chairs", shape: "rect" as const, w: 120, h: 18, seats: 0, icon: Rows3 },
      { key: "lounge", label: "Lounge Set", shape: "rect" as const, w: 72, h: 36, seats: 0, icon: Sofa },
      { key: "bench", label: "Bench", shape: "rect" as const, w: 60, h: 18, seats: 0, icon: RectangleHorizontal },
    ],
  },
  {
    label: "Event Features",
    items: [
      { key: "stage", label: "Stage", shape: "rect" as const, w: 144, h: 96, seats: 0, icon: Theater },
      { key: "dancefloor", label: "Dance Floor", shape: "rect" as const, w: 144, h: 144, seats: 0, icon: Music },
      { key: "bar", label: "Bar", shape: "rect" as const, w: 96, h: 30, seats: 0, icon: Wine },
      { key: "dj-booth", label: "DJ Booth", shape: "rect" as const, w: 48, h: 30, seats: 0, icon: Music },
      { key: "buffet", label: "Buffet Line", shape: "rect" as const, w: 120, h: 30, seats: 0, icon: UtensilsCrossed },
      { key: "photo-booth", label: "Photo Booth", shape: "rect" as const, w: 60, h: 48, seats: 0, icon: Camera },
      { key: "lighting", label: "Lighting", shape: "round" as const, radius: 8, seats: 0, icon: Lightbulb },
      { key: "washroom", label: "Washrooms", shape: "rect" as const, w: 60, h: 48, seats: 0, icon: PersonStanding },
      { key: "welcome-table", label: "Welcome Table", shape: "rect" as const, w: 72, h: 30, seats: 0, icon: BookmarkPlus },
    ],
  },
  {
    label: "Shapes",
    items: [
      { key: "shape-rect", label: "Rectangle", shape: "rect" as const, w: 60, h: 40, seats: 0, icon: Square },
      { key: "shape-circle", label: "Circle", shape: "round" as const, radius: 24, seats: 0, icon: Circle },
      { key: "shape-line", label: "Line / Wall", shape: "rect" as const, w: 120, h: 4, seats: 0, icon: Minus },
      { key: "shape-triangle", label: "Triangle", shape: "triangle" as const, radius: 24, seats: 0, icon: Triangle },
    ],
  },
  {
    label: "Greenery",
    items: [
      { key: "bush-round", label: "Round Bush", shape: "round" as const, radius: 18, seats: 0, icon: TreeDeciduous },
      { key: "bush-large", label: "Large Hedge", shape: "rect" as const, w: 72, h: 18, seats: 0, icon: Shrub },
      { key: "bush-small", label: "Small Shrub", shape: "round" as const, radius: 10, seats: 0, icon: Flower2 },
      { key: "tree", label: "Tree", shape: "round" as const, radius: 24, seats: 0, icon: TreePine },
    ],
  },
  {
    label: "Structural",
    items: [
      { key: "door-single", label: "Door", shape: "rect" as const, w: 36, h: 6, seats: 0, icon: DoorOpen },
      { key: "door-double", label: "Double Door", shape: "rect" as const, w: 60, h: 6, seats: 0, icon: DoorOpen },
      { key: "window", label: "Window", shape: "rect" as const, w: 48, h: 4, seats: 0, icon: PanelTop },
    ],
  },
  {
    label: "Tools",
    items: [],
  },
];

const GRID_SCALES = [
  { label: "1 ft", value: 12 },
  { label: "5 ft", value: 60 },
  { label: "10 ft", value: 120 },
];

const GREENERY_KEYS = ["bush-round", "bush-large", "bush-small", "tree"];
const GREENERY_COLOR = "#22c55e";

/* ─── Rounded-back chair SVG path ─── */
const CHAIR_PATH = (size: number) => {
  const s = size;
  const half = s / 2;
  // Flat front (bottom), rounded back (top arc)
  return `M ${-half} ${half} L ${half} ${half} L ${half} ${-half * 0.3} Q ${half} ${-half} 0 ${-half * 1.1} Q ${-half} ${-half} ${-half} ${-half * 0.3} Z`;
};

/* ─── Component ─── */
const SeatingPlanBuilder = ({ plan, onClose, onSave }: SeatingPlanBuilderProps) => {
  const [tables, setTables] = useState<TableItem[]>(plan.canvas_data?.tables || []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [planName, setPlanName] = useState(plan.name);
  const [gridSize, setGridSize] = useState(12);
  const [showGrid, setShowGrid] = useState(true);
  const [showClearance, setShowClearance] = useState(false);
  const [zoom, setZoom] = useState(1);

  // Background image
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(plan.canvas_data?.bgImageUrl || null);
  const [bgOpacity, setBgOpacity] = useState<number>(plan.canvas_data?.bgOpacity ?? 0.3);
  const [uploadingBg, setUploadingBg] = useState(false);

  // Dynamic canvas dimensions
  const [canvasWidth, setCanvasWidth] = useState(plan.width || 1200);
  const [canvasHeight, setCanvasHeight] = useState(plan.height || 800);
  const [showVenueSettings, setShowVenueSettings] = useState(false);

  // Venue rooms (templates from linked vendor)
  interface VenueRoom { id: string; name: string; width_ft: number; height_ft: number; canvas_data: any; }
  const [venueRooms, setVenueRooms] = useState<VenueRoom[]>([]);

  // Sidebar tab
  const [sidebarTab, setSidebarTab] = useState<"assets" | "guests">("assets");

  // Seat color mode
  type SeatColorMode = "category" | "vip" | "rsvp" | "meal";
  const [seatColorMode, setSeatColorMode] = useState<SeatColorMode>("category");

  // Accordion state
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({ Tables: true });

  // Org logo for export
  const [orgLogoUrl, setOrgLogoUrl] = useState<string | null>(null);
  const [orgName, setOrgName] = useState<string>("");

  // Drawing mode
  const [drawingMode, setDrawingMode] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState<{ x: number; y: number }[]>([]);

  // Measure mode
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<{ x: number; y: number }[]>([]);

  // Text label mode
  const [textMode, setTextMode] = useState(false);
  const [textLabels, setTextLabels] = useState<TextLabel[]>(plan.canvas_data?.textLabels || []);
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const textDragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  // Export dialog
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [exportShowGrid, setExportShowGrid] = useState(false);
  const [exportShowSafety, setExportShowSafety] = useState(false);
  const [exportShowGuests, setExportShowGuests] = useState(true);
  const [exportShowGuestNames, setExportShowGuestNames] = useState(true);
  const [exportShowMealIcons, setExportShowMealIcons] = useState(true);
  const [exportShowTableNumbers, setExportShowTableNumbers] = useState(true);
  const [exportShowLabels, setExportShowLabels] = useState(true);

  // Expanded seat flag toggles (per seat key like "tableId-seatIndex")
  const [expandedSeatFlags, setExpandedSeatFlags] = useState<Set<string>>(new Set());

  // Save to vendor
  const [showSaveToVendor, setShowSaveToVendor] = useState(false);
  const [importingFloorPlan, setImportingFloorPlan] = useState(false);
  const [showQuoTopUp, setShowQuoTopUp] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [locationVendors, setLocationVendors] = useState<{ id: string; name: string }[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState<string>("");
  const [savingToVendor, setSavingToVendor] = useState(false);
  const [roomTemplateName, setRoomTemplateName] = useState("");

  // Event guests integration
  interface EventGuest { id: string; name: string; email: string | null; category: string; status: string; notes: string | null; custom_fields: Record<string, string>; }
  const [eventGuests, setEventGuests] = useState<EventGuest[]>([]);
  useEffect(() => {
    if (!plan.trip_id) return;
    (async () => {
      const { data } = await (supabase.from("event_guests" as any).select("*").eq("event_id", plan.trip_id).eq("status", "confirmed").order("name") as any);
      setEventGuests((data as EventGuest[]) || []);
    })();
    const channel = supabase.channel(`sp-guests-${plan.trip_id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_guests", filter: `event_id=eq.${plan.trip_id}` }, () => {
        (async () => {
          const { data } = await (supabase.from("event_guests" as any).select("*").eq("event_id", plan.trip_id).eq("status", "confirmed").order("name") as any);
          setEventGuests((data as EventGuest[]) || []);
        })();
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [plan.trip_id]);

  // Get all assigned guest names across all tables
  const getAssignedGuestNames = useCallback(() => {
    const assigned = new Set<string>();
    tables.forEach(t => {
      if (t.seatNames) {
        Object.values(t.seatNames).forEach(n => { if (n) assigned.add(n); });
      }
    });
    return assigned;
  }, [tables]);

  const CATEGORY_COLORS: Record<string, string> = { VIP: "#eab308", Family: "#3b82f6", Child: "#f59e0b", Vendor: "#8b5cf6", Friend: "#10b981", General: "#6b7280", Colleague: "#06b6d4", "Plus One": "#ec4899" };

  // DnD guest assignment state
  const [guestSearchTerm, setGuestSearchTerm] = useState("");
  const [activeDragGuest, setActiveDragGuest] = useState<EventGuest | null>(null);
  const [showUnseatConfirm, setShowUnseatConfirm] = useState(false);
  const [pendingUnseat, setPendingUnseat] = useState<{ tableId: string; seatIdx: number; guestName: string } | null>(null);
  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const canvasRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const justSelectedRef = useRef(false);
  const bgInputRef = useRef<HTMLInputElement>(null);

  const selected = tables.find((t) => t.id === selectedId);
  const seatedTables = tables.filter((t) => t.seats > 0 || t.shape === "ceremony-chairs");

  // Derive unseated guests for DnD sidebar
  const assignedGuestNames = getAssignedGuestNames();
  const unseatedGuests = eventGuests.filter(g => !assignedGuestNames.has(g.name));
  const filteredUnseated = unseatedGuests.filter(g =>
    g.name.toLowerCase().includes(guestSearchTerm.toLowerCase()) ||
    g.category.toLowerCase().includes(guestSearchTerm.toLowerCase())
  );

  // Compute absolute seat positions for HTML droppable overlays
  const getSeatPositions = useCallback(() => {
    const positions: { id: string; x: number; y: number; tableId: string; seatIdx: number; guestName?: string }[] = [];
    for (const table of tables) {
      if (table.seats <= 0) continue;
      const rot = (table.rotation * Math.PI) / 180;
      const rotatePoint = (lx: number, ly: number) => ({
        x: table.x + lx * Math.cos(rot) - ly * Math.sin(rot),
        y: table.y + lx * Math.sin(rot) + ly * Math.cos(rot),
      });
      if (table.shape === "round" || table.shape === "highboy" || table.shape === "triangle") {
        const dist = (table.radius || 35) + 12;
        for (let i = 0; i < table.seats; i++) {
          const angle = (2 * Math.PI * i) / table.seats - Math.PI / 2;
          const p = rotatePoint(Math.cos(angle) * dist, Math.sin(angle) * dist);
          positions.push({ id: `seat-${table.id}-${i}`, tableId: table.id, seatIdx: i, guestName: table.seatNames?.[i], ...p });
        }
      } else {
        const tw = table.w || 80;
        const th = table.h || 50;
        const showTop = table.sideTop !== false;
        const showBottom = table.sideBottom !== false;
        const activeSides = (showTop ? 1 : 0) + (showBottom ? 1 : 0);
        const perSide = activeSides > 0 ? Math.ceil(table.seats / activeSides) : 0;
        const usableW = tw - 12;
        const gap = Math.min(14, usableW / Math.max(perSide, 1));
        const startX = -((perSide - 1) * gap) / 2;
        let seatIdx = 0;
        if (showTop) {
          for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
            const p = rotatePoint(startX + i * gap, -(th / 2 + 10));
            positions.push({ id: `seat-${table.id}-${seatIdx}`, tableId: table.id, seatIdx, guestName: table.seatNames?.[seatIdx], ...p });
          }
        }
        if (showBottom) {
          for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
            const p = rotatePoint(startX + i * gap, th / 2 + 10);
            positions.push({ id: `seat-${table.id}-${seatIdx}`, tableId: table.id, seatIdx, guestName: table.seatNames?.[seatIdx], ...p });
          }
        }
      }
    }
    return positions;
  }, [tables]);

  // DnD handlers for guest assignment
  const handleGuestDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current;
    if (data?.type === "guest") {
      setActiveDragGuest(data.guest);
    } else if (data?.type === "seated-guest") {
      setActiveDragGuest({ id: "", name: data.guestName, email: null, category: "", status: "", notes: null, custom_fields: {} });
    }
  };

  const handleGuestDragEnd = (event: DragEndEvent) => {
    setActiveDragGuest(null);
    const { active, over } = event;
    if (!over) return;
    const activeData = active.data.current;
    const overId = String(over.id);

    if (activeData?.type === "guest" && overId.startsWith("seat-")) {
      const withoutPrefix = overId.slice(5);
      const lastDash = withoutPrefix.lastIndexOf("-");
      const tableId = withoutPrefix.slice(0, lastDash);
      const seatIdx = parseInt(withoutPrefix.slice(lastDash + 1));
      const guest = activeData.guest as EventGuest;
      setTables(prev => prev.map(t => {
        if (t.id === tableId) return { ...t, seatNames: { ...(t.seatNames || {}), [seatIdx]: guest.name } };
        return t;
      }));
      toast.success(`Seated ${guest.name}`);
    }

    if (overId === "unseat-zone" && activeData?.type === "seated-guest") {
      const { tableId, seatIdx, guestName } = activeData;
      setPendingUnseat({ tableId, seatIdx, guestName });
      setShowUnseatConfirm(true);
    }
  };

  const confirmUnseat = () => {
    if (!pendingUnseat) return;
    const { tableId, seatIdx } = pendingUnseat;
    setTables(prev => prev.map(t => {
      if (t.id === tableId) {
        const newNames = { ...(t.seatNames || {}) };
        delete newNames[seatIdx];
        return { ...t, seatNames: newNames };
      }
      return t;
    }));
    toast.success(`Unseated ${pendingUnseat.guestName}`);
    setShowUnseatConfirm(false);
    setPendingUnseat(null);
  };

  /* ─── Accordion toggle ─── */
  const toggleCategory = (label: string) => {
    setOpenCategories((prev) => {
      const wasOpen = prev[label];
      // Close all others, only open the clicked one
      const next: Record<string, boolean> = {};
      if (!wasOpen) next[label] = true;
      return next;
    });
  };

  /* ─── Actions ─── */
  const snapToGrid = (v: number) => Math.round(v / gridSize) * gridSize;

  const addAssetAt = (asset: any, x: number, y: number) => {
    if (asset.key === "ceremony-chairs") {
      const newItem: TableItem = {
        id: crypto.randomUUID(),
        label: "Ceremony Chairs",
        x, y,
        shape: "ceremony-chairs",
        seats: 0,
        rotation: 0,
        color: TABLE_COLORS[tables.length % TABLE_COLORS.length],
        category: "ceremony-chairs",
        chairRows: 5,
        chairCols: 8,
        curvature: 0,
      };
      setTables((prev) => [...prev, newItem]);
      setSelectedId(newItem.id);
      return;
    }

    const isSquareHighboy = asset.key === "highboy-sq";
    const isGreenery = GREENERY_KEYS.includes(asset.key);
    const newItem: TableItem = {
      id: crypto.randomUUID(),
      label: asset.label,
      x, y,
      shape: isSquareHighboy ? "rect" : asset.shape,
      radius: (!isSquareHighboy && (asset.shape === "round" || asset.shape === "highboy" || asset.shape === "triangle")) ? asset.radius : undefined,
      w: (asset.shape === "rect" || isSquareHighboy) ? (isSquareHighboy ? 24 : asset.w) : undefined,
      h: (asset.shape === "rect" || isSquareHighboy) ? (isSquareHighboy ? 24 : asset.h) : undefined,
      seats: asset.seats,
      rotation: 0,
      color: isGreenery ? GREENERY_COLOR : TABLE_COLORS[tables.length % TABLE_COLORS.length],
      category: asset.key,
      sideTop: true,
      sideBottom: true,
      seatNames: {},
    };
    setTables((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
  };

  const addAsset = (asset: any) => {
    addAssetAt(asset, canvasWidth / 2, canvasHeight / 2);
  };

  const updateTable = (id: string, updates: Partial<TableItem>) => {
    setTables((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
  };

  const duplicateSelected = useCallback(() => {
    if (!selectedId) return;
    const source = tables.find((t) => t.id === selectedId);
    if (!source) return;
    const clone: TableItem = {
      ...source,
      id: crypto.randomUUID(),
      x: source.x + 30,
      y: source.y + 30,
      seatNames: source.seatNames ? { ...source.seatNames } : undefined,
      seatFlags: source.seatFlags
        ? Object.fromEntries(Object.entries(source.seatFlags).map(([k, v]) => [k, [...v]]))
        : undefined,
      points: source.points ? source.points.map((p) => ({ ...p })) : undefined,
    };
    setTables((prev) => [...prev, clone]);
    setSelectedId(clone.id);
  }, [selectedId, tables]);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    setTables((prev) => prev.filter((t) => t.id !== selectedId));
    setSelectedId(null);
  }, [selectedId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        deleteSelected();
      }
      if (e.key === "Escape" && drawingMode) {
        finishDrawing();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [deleteSelected, drawingMode, drawingPoints]);

  // Fetch org logo for export branding
  useEffect(() => {
    (async () => {
      const { data: role } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      if (!role?.org_id) return;
      const { data: org } = await supabase
        .from("organizations")
        .select("name, logo_url")
        .eq("id", role.org_id)
        .maybeSingle();
      if (org) {
        setOrgName((org as any).name || "");
        setOrgLogoUrl((org as any).logo_url || null);
      }
    })();
  }, []);

  // Load venue rooms for the trip's location vendors
  useEffect(() => {
    if (!plan.trip_id) return;
    const loadRooms = async () => {
      const { data: tvs } = await (supabase
        .from("trip_vendors" as any)
        .select("vendor_id, vendors:vendor_id(vendor_type)")
        .eq("trip_id", plan.trip_id) as any);
      const locationVendorIds = ((tvs as any[]) || [])
        .filter((tv: any) => tv.vendors?.vendor_type === "location")
        .map((tv: any) => tv.vendor_id);
      if (locationVendorIds.length === 0) return;
      const { data: rooms } = await (supabase
        .from("vendor_rooms" as any)
        .select("id, name, width_ft, height_ft, canvas_data")
        .in("vendor_id", locationVendorIds)
        .order("sort_order") as any);
      setVenueRooms((rooms as VenueRoom[]) || []);
    };
    loadRooms();
  }, [plan.trip_id]);

  const applyRoomTemplate = (room: VenueRoom) => {
    setCanvasWidth(room.width_ft * 12);
    setCanvasHeight(room.height_ft * 12);
    if (room.canvas_data?.tables?.length > 0) {
      setTables(room.canvas_data.tables);
    } else {
      setTables([]);
    }
    setPlanName(room.name);
    toast.success(`Applied room template: ${room.name}`);
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      tables,
      textLabels,
      _name: planName,
      bgImageUrl,
      bgOpacity,
      canvasWidth,
      canvasHeight,
    });
    setSaving(false);
  };

  /* ─── Background Upload ─── */
  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBg(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `floor-plans/${plan.id}/bg-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("itinerary-files").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from("itinerary-files").getPublicUrl(path);
      setBgImageUrl(urlData.publicUrl);
      toast.success("Background uploaded");
    } catch {
      toast.error("Upload failed");
    }
    setUploadingBg(false);
    if (bgInputRef.current) bgInputRef.current.value = "";
  };

  /* ─── Import Floor Plan via AI ─── */
  const handleImportFloorPlan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Deduct 7 Quos before processing
    try {
      const { data: deductData, error: deductErr } = await supabase.functions.invoke("deduct-quos", {
        body: { action: "floor_plan_import", cost: 7 },
      });
      if (deductErr || deductData?.error === "insufficient_quos") {
        setShowQuoTopUp(true);
        if (importInputRef.current) importInputRef.current.value = "";
        return;
      }
    } catch {
      setShowQuoTopUp(true);
      if (importInputRef.current) importInputRef.current.value = "";
      return;
    }

    setImportingFloorPlan(true);
    try {
      // Upload to storage
      const ext = file.name.split(".").pop();
      const path = `floor-plans/${plan.id}/import-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("itinerary-files").upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      const { data: urlData } = supabase.storage.from("itinerary-files").getPublicUrl(path);
      const imageUrl = urlData.publicUrl;

      toast.info("Analyzing floor plan... this may take a moment");

      const { data: fnData, error: fnErr } = await supabase.functions.invoke("analyze-floor-plan", {
        body: { imageUrl },
      });
      if (fnErr) throw fnErr;
      if (fnData?.error) throw new Error(fnData.error);

      const PX_PER_FT = 12;
      const room = fnData.room;
      if (room?.width_ft && room?.height_ft) {
        const newW = Math.round(room.width_ft * PX_PER_FT);
        const newH = Math.round(room.height_ft * PX_PER_FT);
        setCanvasWidth(newW);
        setCanvasHeight(newH);
      }

      const cW = room?.width_ft ? Math.round(room.width_ft * PX_PER_FT) : canvasWidth;
      const cH = room?.height_ft ? Math.round(room.height_ft * PX_PER_FT) : canvasHeight;

      const TYPE_MAP: Record<string, { category: string; shape: TableItem["shape"] }> = {
        "round-table": { category: "round", shape: "round" },
        "rect-table": { category: "rect", shape: "rect" },
        "bar": { category: "bar", shape: "rect" },
        "stage": { category: "stage", shape: "rect" },
        "dancefloor": { category: "dancefloor", shape: "rect" },
        "dj-booth": { category: "dj-booth", shape: "rect" },
        "buffet": { category: "buffet", shape: "rect" },
        "photo-booth": { category: "photo-booth", shape: "rect" },
        "lounge": { category: "lounge", shape: "rect" },
        "cake-table": { category: "cake-table", shape: "round" },
        "ceremony-chairs": { category: "ceremony-chairs", shape: "ceremony-chairs" },
        "highboy": { category: "highboy-ci", shape: "highboy" },
        "door": { category: "door-single", shape: "rect" },
        "window": { category: "window", shape: "rect" },
        "welcome-table": { category: "welcome-table", shape: "rect" },
        "washroom": { category: "washroom", shape: "rect" },
        "tree": { category: "tree", shape: "round" },
        "bush": { category: "bush-round", shape: "round" },
        "shape-rect": { category: "shape-rect", shape: "rect" },
        "shape-circle": { category: "shape-circle", shape: "round" },
        "wall": { category: "shape-line", shape: "rect" },
      };

      const GREENERY_CATS = new Set(["tree", "bush-round", "bush-large", "bush-small"]);

      const newTables: TableItem[] = (fnData.elements || []).map((el: any, idx: number) => {
        const mapped = TYPE_MAP[el.type] || { category: "shape-rect", shape: "rect" as const };
        const x = Math.round((el.x_pct / 100) * cW);
        const y = Math.round((el.y_pct / 100) * cH);

        const item: TableItem = {
          id: crypto.randomUUID(),
          label: el.label || `${el.type} ${idx + 1}`,
          x, y,
          shape: mapped.shape,
          seats: el.seats || 0,
          rotation: el.rotation || 0,
          color: GREENERY_CATS.has(mapped.category) ? GREENERY_COLOR : TABLE_COLORS[idx % TABLE_COLORS.length],
          category: mapped.category,
          sideTop: true,
          sideBottom: true,
          seatNames: {},
        };

        if (el.shape === "round" || mapped.shape === "round" || mapped.shape === "highboy") {
          item.radius = el.radius_ft ? Math.round(el.radius_ft * PX_PER_FT) : 30;
        } else {
          item.w = el.width_ft ? Math.round(el.width_ft * PX_PER_FT) : 72;
          item.h = el.height_ft ? Math.round(el.height_ft * PX_PER_FT) : 30;
        }

        return item;
      });

      if (tables.length > 0) {
        const confirmed = window.confirm(`Found ${newTables.length} elements. This will replace the current layout. Continue?`);
        if (!confirmed) {
          setImportingFloorPlan(false);
          if (importInputRef.current) importInputRef.current.value = "";
          return;
        }
      }

      setTables(newTables);
      toast.success(`Imported ${newTables.length} elements${room?.width_ft ? ` — Room: ${room.width_ft}×${room.height_ft} ft` : ""}`);
    } catch (err: any) {
      console.error("Import error:", err);
      toast.error(err?.message || "Import failed");
    }
    setImportingFloorPlan(false);
    if (importInputRef.current) importInputRef.current.value = "";
  };

  /* ─── Build Inventory ─── */
  const buildInventory = () => {
    const inv: { label: string; qty: number }[] = [];
    const counts = new Map<string, { label: string; qty: number }>();
    let totalChairs = 0;

    tables.forEach((t) => {
      // Build a shape-type suffix so inventory always shows type even if label was renamed
      const shapeType = t.shape === "round" ? "Round Table"
        : t.shape === "highboy" ? (t.w === t.h ? "Square High-top" : "Circle High-top")
        : t.shape === "rect" ? "Rect Table"
        : t.shape === "triangle" ? "Triangle Table"
        : "";

      let displayLabel = t.label;
      if (t.shape === "round" || t.shape === "highboy" || t.shape === "triangle") {
        const diamInches = Math.round(((t.radius || 30) * 2));
        displayLabel = `${diamInches}" ${shapeType}`;
      } else if (t.shape === "rect" && t.category !== "chair" && t.category !== "single-chair") {
        const wIn = Math.round(t.w || 80);
        const hIn = Math.round(t.h || 50);
        displayLabel = `${wIn}"×${hIn}" ${shapeType}`;
      } else if (t.shape === "ceremony-chairs") {
        displayLabel = `Ceremony Chairs (${t.chairRows || 5}×${t.chairCols || 8})`;
      }

      // Count chairs for this item
      const seatCount = getTableSeatCount(t);
      if (t.shape === "ceremony-chairs") {
        totalChairs += seatCount;
      } else if (t.category === "chair" || t.category === "single-chair") {
        totalChairs += 1;
      } else {
        totalChairs += seatCount;
      }

      const existing = counts.get(displayLabel);
      if (existing) {
        existing.qty++;
      } else {
        counts.set(displayLabel, { label: displayLabel, qty: 1 });
      }
    });

    counts.forEach((v) => inv.push(v));

    // Add total chairs line
    if (totalChairs > 0) {
      inv.push({ label: "🪑 Total Chairs Needed", qty: totalChairs });
    }

    return inv;
  };

  /* ─── PDF Export ─── */
  const exportPDF = async (opts: { showGrid: boolean; showSafety: boolean; showGuests: boolean }) => {
    const svgEl = canvasRef.current;
    if (!svgEl) return;

    // Temporarily toggle grid/clearance state for the SVG clone
    const prevGrid = showGrid;
    const prevClearance = showClearance;
    setShowGrid(opts.showGrid);
    setShowClearance(opts.showSafety);

    // Wait for re-render
    await new Promise((r) => setTimeout(r, 100));

    const freshSvg = canvasRef.current;
    if (!freshSvg) return;

    const inventory = buildInventory();
    const totalSeats = tables.reduce((a, t) => a + getTableSeatCount(t), 0);

    // Collect active flags
    const activeFlags = new Set<SeatFlag>();
    tables.forEach(t => {
      if (t.seatFlags) Object.values(t.seatFlags).forEach(flags => flags.forEach(f => activeFlags.add(f)));
    });
    const flagArr = SEAT_FLAGS.filter(f => activeFlags.has(f.key));

    // Build guest list data
    const guestListTables = opts.showGuests
      ? seatedTables.filter(t => {
          const sc = getTableSeatCount(t);
          for (let i = 0; i < sc; i++) { if (t.seatNames?.[i]) return true; }
          return false;
        })
      : [];

    const clone = freshSvg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");

    const svgStr = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    // Restore original states
    setShowGrid(prevGrid);
    setShowClearance(prevClearance);

    // Load logo
    const logoUrl = orgLogoUrl || eqLogo;
    const logoImg = new Image();
    logoImg.crossOrigin = "anonymous";
    const logoReady = new Promise<HTMLImageElement>((resolve) => {
      logoImg.onload = () => resolve(logoImg);
      logoImg.onerror = () => resolve(logoImg);
      logoImg.src = logoUrl;
    });

    const img = new Image();
    img.onload = async () => {
      const loadedLogo = await logoReady;
      const scale = 2;
      const headerH = 120;
      const statsBarH = 56;
      const inventoryRowH = 28;
      const inventoryCols = 3;
      const inventoryRows = Math.ceil(inventory.length / inventoryCols);
      const inventoryH = inventory.length > 0 ? 44 + inventoryRows * inventoryRowH + 20 : 0;
      const legendH = flagArr.length > 0 ? 56 : 0;
      const guestListH = guestListTables.length > 0
        ? 70 + guestListTables.reduce((a, t) => a + 40 + getTableSeatCount(t) * 24, 0)
        : 0;
      const footerH = 56;
      const canvasW = canvasWidth * scale;
      const canvasSectionH = canvasHeight * scale;
      const totalH = headerH + statsBarH + canvasSectionH + 40 + inventoryH + legendH + guestListH + footerH;

      const c = document.createElement("canvas");
      c.width = canvasW;
      c.height = totalH;
      const ctx = c.getContext("2d")!;

      // ── Full Background ──
      ctx.fillStyle = "#f8f7f5";
      ctx.fillRect(0, 0, canvasW, totalH);

      // ── Header ──
      // Subtle gradient header
      const headerGrad = ctx.createLinearGradient(0, 0, canvasW, 0);
      headerGrad.addColorStop(0, "#1a1f1f");
      headerGrad.addColorStop(1, "#2a2f2f");
      ctx.fillStyle = headerGrad;
      ctx.fillRect(0, 0, canvasW, headerH);

      // Logo (left)
      if (loadedLogo.complete && loadedLogo.naturalWidth > 0) {
        const logoH = 40;
        const logoW = (loadedLogo.naturalWidth / loadedLogo.naturalHeight) * logoH;
        ctx.drawImage(loadedLogo, 40, (headerH - logoH) / 2, logoW, logoH);
      }

      // Plan name + meta (right aligned)
      ctx.textAlign = "right";
      ctx.fillStyle = "#e8e2db";
      ctx.font = "600 30px 'Poppins', system-ui, sans-serif";
      ctx.fillText(planName, canvasW - 40, headerH / 2 - 6);
      ctx.font = "400 13px 'Raleway', system-ui, sans-serif";
      ctx.fillStyle = "#9a9490";
      ctx.fillText(new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }), canvasW - 40, headerH / 2 + 18);
      ctx.textAlign = "left";

      // ── Stats Bar ──
      let y = headerH;
      ctx.fillStyle = "#f0ece8";
      ctx.fillRect(0, y, canvasW, statsBarH);
      ctx.strokeStyle = "#e2ded8";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y + statsBarH); ctx.lineTo(canvasW, y + statsBarH); ctx.stroke();

      const stats = [
        { label: "Tables", value: String(seatedTables.length) },
        { label: "Total Seats", value: String(totalSeats) },
        { label: "Objects", value: String(tables.filter(t => t.seats <= 0 && t.shape !== "ceremony-chairs").length) },
        { label: "Dimensions", value: `${Math.round(canvasWidth / 12)} × ${Math.round(canvasHeight / 12)} ft` },
      ];
      const statW = canvasW / stats.length;
      stats.forEach((stat, idx) => {
        const sx = statW * idx + statW / 2;
        ctx.textAlign = "center";
        ctx.fillStyle = "#1a1f1f";
        ctx.font = "700 18px 'Poppins', system-ui, sans-serif";
        ctx.fillText(stat.value, sx, y + 24);
        ctx.fillStyle = "#8a8580";
        ctx.font = "400 10px 'Raleway', system-ui, sans-serif";
        ctx.fillText(stat.label.toUpperCase(), sx, y + 42);
        // Divider between stats
        if (idx < stats.length - 1) {
          ctx.strokeStyle = "#ddd8d2";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(statW * (idx + 1), y + 12);
          ctx.lineTo(statW * (idx + 1), y + statsBarH - 12);
          ctx.stroke();
        }
      });
      ctx.textAlign = "left";
      y += statsBarH;

      // ── Floor Plan Canvas ──
      y += 16;
      // Card shadow
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.06)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = "#ffffff";
      const cardX = 32;
      const cardW = canvasW - 64;
      ctx.beginPath();
      ctx.roundRect(cardX, y, cardW, canvasSectionH + 8, 12);
      ctx.fill();
      ctx.restore();
      // Border
      ctx.strokeStyle = "#e8e4e0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(cardX, y, cardW, canvasSectionH + 8, 12);
      ctx.stroke();
      ctx.drawImage(img, cardX + 4, y + 4, cardW - 8, canvasSectionH);
      y += canvasSectionH + 24;

      // ── Inventory Section ──
      if (inventory.length > 0) {
        // Section header with accent line
        ctx.fillStyle = "#c4a882";
        ctx.fillRect(40, y, 3, 18);
        ctx.fillStyle = "#1a1f1f";
        ctx.font = "600 15px 'Poppins', system-ui, sans-serif";
        ctx.fillText("INVENTORY", 52, y + 14);
        y += 36;

        // Inventory table
        const colW = (canvasW - 80) / inventoryCols;
        inventory.forEach((item, idx) => {
          const col = idx % inventoryCols;
          const row = Math.floor(idx / inventoryCols);
          const ix = 40 + col * colW;
          const iy = y + row * inventoryRowH;

          // Alternating row bg
          if (row % 2 === 0) {
            ctx.fillStyle = "#f4f1ed";
            ctx.fillRect(ix, iy, colW - 8, inventoryRowH);
          }

          // Item name
          ctx.fillStyle = "#333";
          ctx.font = "500 12px 'Raleway', system-ui, sans-serif";
          ctx.fillText(item.label, ix + 10, iy + 18);

          // Quantity badge
          ctx.textAlign = "right";
          ctx.fillStyle = "#c4a882";
          ctx.font = "700 13px 'Poppins', system-ui, sans-serif";
          ctx.fillText(`×${item.qty}`, ix + colW - 18, iy + 18);
          ctx.textAlign = "left";
        });
        y += inventoryRows * inventoryRowH + 20;
      }

      // ── Seat Flag Legend ──
      if (flagArr.length > 0) {
        ctx.fillStyle = "#c4a882";
        ctx.fillRect(40, y, 3, 18);
        ctx.fillStyle = "#1a1f1f";
        ctx.font = "600 15px 'Poppins', system-ui, sans-serif";
        ctx.fillText("LEGEND", 52, y + 14);
        let lx = 140;
        flagArr.forEach((flag) => {
          // Pill background
          const text = `${flag.emoji} ${flag.label}`;
          const tw = ctx.measureText(text).width + 24;
          ctx.fillStyle = flag.color + "15";
          ctx.beginPath();
          ctx.roundRect(lx, y + 2, tw, 22, 11);
          ctx.fill();
          ctx.strokeStyle = flag.color + "40";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(lx, y + 2, tw, 22, 11);
          ctx.stroke();
          ctx.fillStyle = flag.color;
          ctx.font = "500 11px 'Raleway', system-ui, sans-serif";
          ctx.fillText(text, lx + 12, y + 17);
          lx += tw + 10;
        });
        y += legendH;
      }

      // ── Guest List ──
      if (guestListTables.length > 0) {
        // Divider
        ctx.strokeStyle = "#e4e0dc";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(40, y + 4); ctx.lineTo(canvasW - 40, y + 4); ctx.stroke();
        y += 16;

        ctx.fillStyle = "#c4a882";
        ctx.fillRect(40, y, 3, 18);
        ctx.fillStyle = "#1a1f1f";
        ctx.font = "600 15px 'Poppins', system-ui, sans-serif";
        ctx.fillText("GUEST SEATING", 52, y + 14);
        y += 40;

        guestListTables.forEach((table) => {
          const sc = getTableSeatCount(table);
          // Table header pill
          ctx.fillStyle = table.color + "12";
          ctx.beginPath();
          ctx.roundRect(40, y, canvasW - 80, 32, 8);
          ctx.fill();
          ctx.strokeStyle = table.color + "30";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(40, y, canvasW - 80, 32, 8);
          ctx.stroke();

          ctx.fillStyle = table.color;
          ctx.beginPath();
          ctx.arc(58, y + 16, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#1a1f1f";
          ctx.font = "600 13px 'Poppins', system-ui, sans-serif";
          ctx.fillText(table.label, 70, y + 20);
          ctx.fillStyle = "#8a8580";
          ctx.font = "400 11px 'Raleway', system-ui, sans-serif";
          ctx.textAlign = "right";
          ctx.fillText(`${sc} seats`, canvasW - 50, y + 20);
          ctx.textAlign = "left";
          y += 36;

          // Guests
          for (let i = 0; i < sc; i++) {
            const name = table.seatNames?.[i];
            const flags = table.seatFlags?.[i] || [];
            
            // Subtle row divider
            if (i > 0) {
              ctx.strokeStyle = "#f0ece8";
              ctx.lineWidth = 0.5;
              ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(canvasW - 60, y); ctx.stroke();
            }

            ctx.fillStyle = "#8a8580";
            ctx.font = "500 10px 'Raleway', system-ui, sans-serif";
            ctx.fillText(`${i + 1}`, 60, y + 14);

            if (name) {
              ctx.fillStyle = "#333";
              ctx.font = "400 12px 'Raleway', system-ui, sans-serif";
              ctx.fillText(name, 82, y + 14);
            } else {
              ctx.fillStyle = "#ccc";
              ctx.font = "italic 11px 'Raleway', system-ui, sans-serif";
              ctx.fillText("—", 82, y + 14);
            }

            if (flags.length > 0) {
              let bx = 82 + ctx.measureText(name || "—").width + 14;
              flags.forEach((fk) => {
                const flag = SEAT_FLAGS.find(f => f.key === fk);
                if (!flag) return;
                const badgeText = `${flag.emoji} ${flag.label}`;
                const badgeW = ctx.measureText(badgeText).width + 16;
                ctx.fillStyle = flag.color + "15";
                ctx.beginPath();
                ctx.roundRect(bx, y + 3, badgeW, 16, 8);
                ctx.fill();
                ctx.fillStyle = flag.color;
                ctx.font = "500 9px 'Raleway', system-ui, sans-serif";
                ctx.fillText(badgeText, bx + 8, y + 14);
                ctx.font = "400 12px 'Raleway', system-ui, sans-serif";
                bx += badgeW + 6;
              });
            }
            y += 22;
          }
          y += 10;
        });
      }

      // ── Footer ──
      ctx.strokeStyle = "#e4e0dc";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(40, y + 4); ctx.lineTo(canvasW - 40, y + 4); ctx.stroke();
      ctx.fillStyle = "#b0a898";
      ctx.font = "400 10px 'Raleway', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Generated by ${orgName || "EventQuo"}`, canvasW / 2, y + 28);
      ctx.textAlign = "left";

      c.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${planName.replace(/\s+/g, "_")}_floor_plan.png`;
        a.click();
        URL.revokeObjectURL(url);
        URL.revokeObjectURL(svgUrl);
        toast.success("Floor plan exported");
      }, "image/png");
    };
    img.src = svgUrl;
  };

  /* ─── Save to Location Vendor ─── */
  const openSaveToVendor = async () => {
    // Fetch location vendors for the org
    const { data: role } = await supabase
      .from("user_roles")
      .select("org_id")
      .eq("role", "admin")
      .limit(1)
      .maybeSingle();
    if (!role?.org_id) { toast.error("Could not determine organization"); return; }
    const { data: vendors } = await (supabase
      .from("vendors" as any)
      .select("id, name")
      .eq("org_id", role.org_id)
      .eq("vendor_type", "location")
      .order("name") as any);
    setLocationVendors((vendors as any[]) || []);
    setRoomTemplateName(planName);
    setSelectedVendorId("");
    setShowSaveToVendor(true);
  };

  const handleSaveToVendor = async () => {
    if (!selectedVendorId || !roomTemplateName.trim()) return;
    setSavingToVendor(true);
    try {
      // Get the next sort_order
      const { data: existing } = await (supabase
        .from("vendor_rooms" as any)
        .select("sort_order")
        .eq("vendor_id", selectedVendorId)
        .order("sort_order", { ascending: false })
        .limit(1) as any);
      const nextOrder = ((existing as any[])?.[0]?.sort_order ?? -1) + 1;

      await (supabase.from("vendor_rooms" as any) as any).insert({
        vendor_id: selectedVendorId,
        name: roomTemplateName.trim(),
        width_ft: Math.round(canvasWidth / 12),
        height_ft: Math.round(canvasHeight / 12),
        canvas_data: { tables, bgImageUrl, bgOpacity },
        sort_order: nextOrder,
      });
      toast.success("Saved as venue room template");
      setShowSaveToVendor(false);
    } catch {
      toast.error("Failed to save template");
    }
    setSavingToVendor(false);
  };

  /* ─── SVG coordinate helper ─── */
  const getSVGPoint = useCallback(
    (e: React.MouseEvent | MouseEvent) => {
      const svg = canvasRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const scaleX = canvasWidth / rect.width;
      const scaleY = canvasHeight / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    },
    [canvasWidth, canvasHeight]
  );

  /* ─── Drag & Drop from sidebar ─── */
  const handleDragStart = (e: React.DragEvent, assetKey: string) => {
    e.dataTransfer.setData("application/floor-plan-asset", assetKey);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const assetKey = e.dataTransfer.getData("application/floor-plan-asset");
    if (!assetKey) return;

    // Find asset definition
    let asset: any = null;
    for (const cat of ASSET_CATEGORIES) {
      asset = cat.items.find((i) => i.key === assetKey);
      if (asset) break;
    }
    if (!asset) return;

    const pt = getSVGPoint(e as any);
    const sx = snapToGrid(pt.x);
    const sy = snapToGrid(pt.y);
    addAssetAt(asset, sx, sy);
  };

  const handleCanvasDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  /* ─── SVG Drag (move existing items) ─── */
  const onPointerDown = useCallback(
    (e: React.PointerEvent, table: TableItem) => {
      if (drawingMode) return;
      e.stopPropagation();
      e.preventDefault();
      const pt = getSVGPoint(e as any);
      dragRef.current = { id: table.id, offsetX: pt.x - table.x, offsetY: pt.y - table.y };
      setSelectedId(table.id);
      justSelectedRef.current = true;

      // If in guests tab and it's a seated table, scroll to it
      if (sidebarTab === "guests" && (table.seats > 0 || table.shape === "ceremony-chairs")) {
        setTimeout(() => {
          const el = document.getElementById(`guest-table-${table.id}`);
          el?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 50);
      }
    },
    [getSVGPoint, drawingMode, sidebarTab]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      // Text label dragging
      if (textDragRef.current) {
        const pt = getSVGPoint(e as any);
        const rawX = pt.x - textDragRef.current.offsetX;
        const rawY = pt.y - textDragRef.current.offsetY;
        const x = Math.max(0, Math.min(canvasWidth, snapToGrid(rawX)));
        const y = Math.max(0, Math.min(canvasHeight, snapToGrid(rawY)));
        setTextLabels(prev => prev.map(l => l.id === textDragRef.current!.id ? { ...l, x, y } : l));
        return;
      }
      if (!dragRef.current) return;
      const pt = getSVGPoint(e as any);
      const rawX = pt.x - dragRef.current.offsetX;
      const rawY = pt.y - dragRef.current.offsetY;
      const x = Math.max(0, Math.min(canvasWidth, snapToGrid(rawX)));
      const y = Math.max(0, Math.min(canvasHeight, snapToGrid(rawY)));
      updateTable(dragRef.current.id, { x, y });
    },
    [getSVGPoint, canvasWidth, canvasHeight, gridSize]
  );

  const onPointerUp = useCallback(() => {
    dragRef.current = null;
    textDragRef.current = null;
  }, []);

  /* ─── Custom Shape Drawing ─── */
  const finishDrawing = useCallback(() => {
    if (drawingPoints.length >= 3) {
      // Calculate centroid
      const cx = drawingPoints.reduce((s, p) => s + p.x, 0) / drawingPoints.length;
      const cy = drawingPoints.reduce((s, p) => s + p.y, 0) / drawingPoints.length;
      const relPoints = drawingPoints.map((p) => ({ x: p.x - cx, y: p.y - cy }));

      const newItem: TableItem = {
        id: crypto.randomUUID(),
        label: "Custom Shape",
        x: cx, y: cy,
        shape: "polygon",
        seats: 0,
        rotation: 0,
        color: TABLE_COLORS[tables.length % TABLE_COLORS.length],
        category: "custom-polygon",
        points: relPoints,
        fillColor: TABLE_COLORS[0] + "18",
        strokeColor: TABLE_COLORS[0],
      };
      setTables((prev) => [...prev, newItem]);
      setSelectedId(newItem.id);
    }
    setDrawingPoints([]);
    setDrawingMode(false);
  }, [drawingPoints, tables.length]);

  const handleCanvasClick = (e: React.MouseEvent) => {
    if (measureMode) {
      const pt = getSVGPoint(e);
      const sx = snapToGrid(pt.x);
      const sy = snapToGrid(pt.y);
      if (measurePoints.length === 0) {
        setMeasurePoints([{ x: sx, y: sy }]);
      } else {
        setMeasurePoints(prev => [...prev.slice(0, 1), { x: sx, y: sy }]);
      }
      return;
    }
    if (textMode) {
      const pt = getSVGPoint(e);
      const sx = snapToGrid(pt.x);
      const sy = snapToGrid(pt.y);
      const newLabel: TextLabel = {
        id: crypto.randomUUID(),
        x: sx, y: sy,
        text: "Label",
        fontSize: 14,
        rotation: 0,
      };
      setTextLabels(prev => [...prev, newLabel]);
      setSelectedLabelId(newLabel.id);
      setSelectedId(null);
      setTextMode(false);
      return;
    }
    if (drawingMode) {
      const pt = getSVGPoint(e);
      const sx = snapToGrid(pt.x);
      const sy = snapToGrid(pt.y);
      setDrawingPoints((prev) => [...prev, { x: sx, y: sy }]);
      return;
    }
    if (justSelectedRef.current) {
      justSelectedRef.current = false;
      return;
    }
    setSelectedId(null);
    setSelectedLabelId(null);
  };

  /* ─── Auto-seat algorithm ─── */
  const autoSeatGuests = () => {
    let seated = 0;
    const updated = tables.map(t => ({ ...t, seatNames: { ...(t.seatNames || {}) } }));
    const assigned = getAssignedGuestNames();
    const available = eventGuests.filter(g => !assigned.has(g.name));

    // Group by last name for family clustering
    const byLastName: Record<string, typeof available> = {};
    available.forEach(g => {
      const parts = g.name.trim().split(/\s+/);
      const last = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : "__single__" + g.id;
      if (!byLastName[last]) byLastName[last] = [];
      byLastName[last].push(g);
    });

    // Sort families largest first so they get placed first
    const familyGroups = Object.values(byLastName).sort((a, b) => b.length - a.length);

    // Build a flat ordered list: families together, +1 pairs together
    const ordered: typeof available = [];
    const added = new Set<string>();
    for (const group of familyGroups) {
      for (const g of group) {
        if (added.has(g.id)) continue;
        ordered.push(g);
        added.add(g.id);
        // If guest has an invited_by or plus_one relationship, pull them adjacent
        const linkedName = (g as any).plus_one_name;
        if (linkedName) {
          const linked = available.find(a => a.name === linkedName && !added.has(a.id));
          if (linked) { ordered.push(linked); added.add(linked.id); }
        }
      }
    }

    const remaining = [...ordered];

    // Phase 1: Match by tableTags (explicit category assignment)
    for (const table of updated) {
      const sc = getTableSeatCount(table);
      const tags = table.tableTags || [];
      if (tags.length === 0) continue;
      for (let i = 0; i < sc; i++) {
        if (table.seatNames?.[i]) continue;
        const idx = remaining.findIndex(g => tags.some(tag => g.category.toLowerCase() === tag.toLowerCase()));
        if (idx >= 0) {
          table.seatNames![i] = remaining[idx].name;
          remaining.splice(idx, 1);
          seated++;
        }
      }
    }

    // Phase 2: Match by table label (legacy category matching)
    for (const table of updated) {
      const sc = getTableSeatCount(table);
      const tl = table.label.toLowerCase();
      for (let i = 0; i < sc; i++) {
        if (table.seatNames?.[i]) continue;
        const idx = remaining.findIndex(g =>
          tl.includes(g.category.toLowerCase()) ||
          g.category.toLowerCase().includes(tl.replace(/table\s*/i, "").trim())
        );
        if (idx >= 0) {
          table.seatNames![i] = remaining[idx].name;
          remaining.splice(idx, 1);
          seated++;
        }
      }
    }

    // Phase 3: Fill remaining — keep family groups together
    for (const table of updated) {
      const sc = getTableSeatCount(table);
      for (let i = 0; i < sc; i++) {
        if (table.seatNames?.[i]) continue;
        if (remaining.length === 0) break;
        table.seatNames![i] = remaining.shift()!.name;
        seated++;
      }
    }

    setTables(updated);
    toast.success(`Seated ${seated} guests. ${remaining.length > 0 ? `${remaining.length} require manual placement.` : "All guests seated!"}`);
  };

  /* ─── Clear all seat assignments ─── */
  const clearAllSeats = () => {
    setTables(prev => prev.map(t => ({ ...t, seatNames: {} })));
    toast.success("All seat assignments cleared");
  };

  const handleCanvasDoubleClick = () => {
    if (drawingMode && drawingPoints.length >= 3) {
      finishDrawing();
    }
  };

  /* ─── Meal Choice Colors (auto-detected from guest data) ─── */
  const MEAL_PALETTE = ["#8b5cf6", "#ef4444", "#eab308", "#f97316", "#10b981", "#3b82f6", "#ec4899", "#06b6d4"];
  const RSVP_COLORS: Record<string, string> = { confirmed: "#10b981", pending: "#6b7280", declined: "#ef4444" };
  const VIP_COLORS: Record<string, string> = { VIP: "#8b5cf6", General: "#6b7280" };

  const mealColorMap = (() => {
    const meals = new Set<string>();
    eventGuests.forEach(g => {
      const m = g.custom_fields?.["Meal Choice"];
      if (m) meals.add(m);
    });
    const map: Record<string, string> = {};
    let i = 0;
    meals.forEach(m => { map[m] = MEAL_PALETTE[i % MEAL_PALETTE.length]; i++; });
    if (!map["No Meal Selected"]) map["No Meal Selected"] = "#f97316";
    return map;
  })();

  /* ─── Lookup seat color based on active color mode ─── */
  const getCategoryColorForSeat = (table: TableItem, seatIdx: number): string | undefined => {
    const guestName = table.seatNames?.[seatIdx];
    if (!guestName) return undefined;
    const guest = eventGuests.find(eg => eg.name === guestName);
    if (!guest) return undefined;
    switch (seatColorMode) {
      case "vip":
        return guest.category === "VIP" ? VIP_COLORS.VIP : VIP_COLORS.General;
      case "rsvp":
        return RSVP_COLORS[guest.status] || RSVP_COLORS.pending;
      case "meal": {
        const meal = guest.custom_fields?.["Meal Choice"];
        return meal ? mealColorMap[meal] : mealColorMap["No Meal Selected"];
      }
      case "category":
      default:
        return CATEGORY_COLORS[guest.category] || undefined;
    }
  };

  const getCategoryLabelForSeat = (table: TableItem, seatIdx: number): string | undefined => {
    const guestName = table.seatNames?.[seatIdx];
    if (!guestName) return undefined;
    const guest = eventGuests.find(eg => eg.name === guestName);
    return guest?.category && guest.category !== "General" ? guest.category : undefined;
  };

  /* ─── Rounded-back chair seat rendering ─── */
  const renderChairSeat = (cx: number, cy: number, rotation: number, key: string, isHighlight = false, flags?: SeatFlag[], categoryColor?: string) => {
    const size = 10;
    const hasFlags = flags && flags.length > 0;
    const flagColor = hasFlags ? SEAT_FLAGS.find(f => f.key === flags[0])?.color : undefined;
    const effectiveColor = categoryColor || flagColor;
    const hasColor = !!effectiveColor;
    return (
      <g key={key} transform={`translate(${cx}, ${cy}) rotate(${rotation})`}>
        <path
          d={CHAIR_PATH(size)}
          fill={effectiveColor ? effectiveColor + "40" : isHighlight ? "hsl(var(--accent) / 0.4)" : "hsl(var(--muted))"}
          stroke={effectiveColor || "hsl(var(--border))"}
          strokeWidth={hasColor ? 1.2 : 0.8}
        />
        {hasFlags && !categoryColor && (
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={6}
            style={{ pointerEvents: "none", userSelect: "none" }}
            transform={`rotate(${-rotation})`}
          >
            {SEAT_FLAGS.find(f => f.key === flags[0])?.emoji}
          </text>
        )}
      </g>
    );
  };

  /* ─── Seat Rendering (with asymmetric sides + rounded chairs) ─── */
  const renderSeats = (table: TableItem) => {
    if (table.seats <= 0) return null;
    const seatEls: React.ReactNode[] = [];
    const getFlags = (idx: number) => table.seatFlags?.[idx] || undefined;
    const getCatColor = (idx: number) => getCategoryColorForSeat(table, idx);

    if (table.shape === "round" || table.shape === "highboy" || table.shape === "triangle") {
      const dist = (table.radius || 35) + 12;
      for (let i = 0; i < table.seats; i++) {
        const angle = (2 * Math.PI * i) / table.seats - Math.PI / 2;
        const cx = Math.cos(angle) * dist;
        const cy = Math.sin(angle) * dist;
        const rotDeg = (angle * 180) / Math.PI + 90;
        seatEls.push(renderChairSeat(cx, cy, rotDeg, `s${i}`, false, getFlags(i), getCatColor(i)));
      }
    } else {
      const tw = table.w || 80;
      const th = table.h || 50;
      const seatSpacing = 14;

      const showTop = table.sideTop !== false;
      const showBottom = table.sideBottom !== false;

      const activeSides = (showTop ? 1 : 0) + (showBottom ? 1 : 0);
      const perSide = activeSides > 0 ? Math.ceil(table.seats / activeSides) : 0;

      const usableW = tw - 12;
      const gap = Math.min(seatSpacing, usableW / Math.max(perSide, 1));
      const startX = -((perSide - 1) * gap) / 2;

      let seatIdx = 0;
      if (showTop) {
        for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
          seatEls.push(renderChairSeat(startX + i * gap, -(th / 2 + 10), 180, `t${i}`, false, getFlags(seatIdx), getCatColor(seatIdx)));
        }
      }
      if (showBottom) {
        for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
          seatEls.push(renderChairSeat(startX + i * gap, th / 2 + 10, 0, `b${i}`, false, getFlags(seatIdx), getCatColor(seatIdx)));
        }
      }
      if (table.headLeft) {
        seatEls.push(renderChairSeat(-(tw / 2 + 10), 0, 90, "hl", true, getFlags(table.seats), getCatColor(table.seats)));
      }
      if (table.headRight) {
        seatEls.push(renderChairSeat(tw / 2 + 10, 0, -90, "hr", true, getFlags(table.seats + (table.headLeft ? 1 : 0)), getCatColor(table.seats + (table.headLeft ? 1 : 0))));
      }
    }
    return seatEls;
  };

  /* ─── Clearance Ring ─── */
  const renderClearance = (table: TableItem) => {
    if (!showClearance) return null;
    const buffer = 36;
    if (table.shape === "round" || table.shape === "highboy" || table.shape === "triangle") {
      return (
        <circle
          r={(table.radius || 30) + buffer}
          fill="none"
          stroke="hsl(var(--destructive) / 0.25)"
          strokeWidth={1}
          strokeDasharray="6 4"
        />
      );
    }
    if (table.shape === "polygon") return null;
    const w = (table.w || 80) + buffer * 2;
    const h = (table.h || 50) + buffer * 2;
    return (
      <rect
        x={-w / 2} y={-h / 2} width={w} height={h} rx={6}
        fill="none" stroke="hsl(var(--destructive) / 0.25)" strokeWidth={1} strokeDasharray="6 4"
      />
    );
  };

  /* ─── Ceremony chairs with curvature ─── */
  const renderCeremonyChairs = (table: TableItem, isSelected: boolean) => {
    const rows = table.chairRows || 5;
    const cols = table.chairCols || 8;
    const cs = 18;
    const gap = 4;
    const curvature = table.curvature || 0;
    const chairs: React.ReactNode[] = [];

    if (curvature <= 0) {
      // Flat grid
      const totalW = cols * cs + (cols - 1) * gap;
      const totalH = rows * cs + (rows - 1) * gap;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = -totalW / 2 + c * (cs + gap) + cs / 2;
          const cy = -totalH / 2 + r * (cs + gap) + cs / 2;
          chairs.push(
            <g key={`${r}-${c}`} transform={`translate(${cx}, ${cy})`}>
              <path
                d={CHAIR_PATH(cs * 0.75)}
                fill={table.color + "25"}
                stroke={isSelected ? "hsl(var(--primary))" : table.color}
                strokeWidth={isSelected ? 1.5 : 0.8}
              />
            </g>
          );
        }
      }
    } else {
      // Arc layout: each row is a concentric arc
      const baseRadius = 80 + (1 - curvature) * 200; // tighter curve = smaller radius
      const arcSpan = Math.PI * (0.3 + curvature * 0.5); // how wide the arc spans

      for (let r = 0; r < rows; r++) {
        const rowRadius = baseRadius + r * (cs + gap);
        for (let c = 0; c < cols; c++) {
          // Distribute chairs evenly along the arc
          const t = cols > 1 ? c / (cols - 1) : 0.5;
          const angle = -arcSpan / 2 + t * arcSpan + Math.PI / 2; // start from top
          const cx = Math.cos(angle) * rowRadius;
          const cy = Math.sin(angle) * rowRadius - baseRadius; // offset so center row is at origin
          const rotDeg = (angle * 180) / Math.PI - 90; // face center
          chairs.push(
            <g key={`${r}-${c}`} transform={`translate(${cx}, ${cy}) rotate(${rotDeg})`}>
              <path
                d={CHAIR_PATH(cs * 0.75)}
                fill={table.color + "25"}
                stroke={isSelected ? "hsl(var(--primary))" : table.color}
                strokeWidth={isSelected ? 1.5 : 0.8}
              />
            </g>
          );
        }
      }
    }
    return <g>{chairs}</g>;
  };

  /* ─── Get total seat count for a table ─── */
  const getTableSeatCount = (t: TableItem) => {
    if (t.shape === "ceremony-chairs") return (t.chairRows || 5) * (t.chairCols || 8);
    return t.seats + (t.headLeft ? 1 : 0) + (t.headRight ? 1 : 0);
  };

  /* ─── Render chair asset (standalone) ─── */
  const renderStandaloneChair = (table: TableItem, isSelected: boolean) => {
    const s = (table.w || 18) * 0.75;
    return (
      <path
        d={CHAIR_PATH(s)}
        fill={table.color + "25"}
        stroke={isSelected ? "hsl(var(--primary))" : table.color}
        strokeWidth={isSelected ? 2.5 : 1.5}
      />
    );
  };

  /* ─── Render ─── */
  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* ── Top toolbar ── */}
      <div className="h-14 border-b border-border flex items-center justify-between px-4 shrink-0 bg-background">
        <div className="flex items-center gap-3">
          <img src={eqLogo} alt="EventQuo" className="h-7 opacity-80" />
          <Separator orientation="vertical" className="h-6" />
          <Button size="sm" variant="ghost" onClick={onClose}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <Separator orientation="vertical" className="h-6" />
          <Input
            className="h-8 w-52 text-sm font-medium border-transparent hover:border-border focus:border-border transition-colors"
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <Separator orientation="vertical" className="h-6" />

          {/* Grid controls */}
          <div className="flex items-center gap-1 mr-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant={showGrid ? "secondary" : "ghost"} className="h-8 w-8" onClick={() => setShowGrid(!showGrid)}>
                  <Grid3X3 className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Toggle Grid</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant={showClearance ? "secondary" : "ghost"} className="h-8 w-8" onClick={() => setShowClearance(!showClearance)}>
                  {showClearance ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Safety Clearance (3ft)</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant={showVenueSettings ? "secondary" : "ghost"} className="h-8 w-8" onClick={() => setShowVenueSettings(!showVenueSettings)}>
                  <Settings2 className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Venue Settings</TooltipContent>
            </Tooltip>
          </div>

          <Separator orientation="vertical" className="h-6" />

          {/* Grid scale */}
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-1 mx-2">
                <span className="text-[10px] text-muted-foreground mr-1">Snap</span>
                {GRID_SCALES.map((s) => (
                  <Button key={s.value} size="sm" variant={gridSize === s.value ? "secondary" : "ghost"} className="h-7 text-xs px-2" onClick={() => setGridSize(s.value)}>
                    {s.label}
                  </Button>
                ))}
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[200px] text-center">
              Grid snap spacing — elements will snap to this distance when dragged
            </TooltipContent>
          </Tooltip>

          <Separator orientation="vertical" className="h-6" />

          {/* Zoom */}
          <div className="flex items-center gap-1 mx-2">
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}>
              <ZoomOut className="w-3.5 h-3.5" />
            </Button>
            <span className="text-xs text-muted-foreground w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
              <ZoomIn className="w-3.5 h-3.5" />
            </Button>
          </div>

          <Separator orientation="vertical" className="h-6" />

          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" onClick={() => setShowExportDialog(true)}>
                <Download className="w-3.5 h-3.5 mr-1" /> Export
              </Button>
            </TooltipTrigger>
            <TooltipContent>Export as Image</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="outline" onClick={openSaveToVendor}>
                <BookmarkPlus className="w-3.5 h-3.5 mr-1" /> Save to Venue
              </Button>
            </TooltipTrigger>
            <TooltipContent>Save as venue room template</TooltipContent>
          </Tooltip>

          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Save className="w-3.5 h-3.5 mr-1" />}
            Save
          </Button>
        </div>
      </div>

      {/* Drawing mode banner */}
      {drawingMode && (
        <div className="bg-primary/10 border-b border-primary/20 px-4 py-2 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Pen className="w-4 h-4 text-primary" />
            <span className="text-sm text-primary font-medium">Drawing Mode</span>
            <span className="text-xs text-muted-foreground">Click to place points. Double-click or press Esc to finish ({drawingPoints.length} points placed)</span>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDrawingPoints([]); setDrawingMode(false); }}>
              Cancel
            </Button>
            <Button size="sm" className="h-7 text-xs" onClick={finishDrawing} disabled={drawingPoints.length < 3}>
              Finish Shape
            </Button>
          </div>
        </div>
      )}

      {/* Text mode banner */}
      {textMode && (
        <div className="bg-accent/10 border-b border-accent/20 px-4 py-2 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Type className="w-4 h-4 text-accent" />
            <span className="text-sm text-accent font-medium">Text Tool</span>
            <span className="text-xs text-muted-foreground">Click anywhere on the canvas to place a label</span>
          </div>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setTextMode(false)}>
            Cancel
          </Button>
        </div>
      )}

      {/* Venue Settings Panel */}
      {showVenueSettings && (
        <div className="border-b border-border bg-muted/30 px-4 py-3 flex items-center gap-6 shrink-0">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Width (ft)</label>
            <Input
              className="h-8 w-20 text-sm"
              type="number"
              min={10}
              max={500}
              value={Math.round(canvasWidth / 12)}
              onChange={(e) => setCanvasWidth(Math.max(120, (parseInt(e.target.value) || 100) * 12))}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Height (ft)</label>
            <Input
              className="h-8 w-20 text-sm"
              type="number"
              min={10}
              max={500}
              value={Math.round(canvasHeight / 12)}
              onChange={(e) => setCanvasHeight(Math.max(120, (parseInt(e.target.value) || 67) * 12))}
            />
          </div>
          {venueRooms.length > 0 && (
            <>
              <Separator orientation="vertical" className="h-6" />
              <div className="flex items-center gap-2">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Room Template</label>
                {venueRooms.map((room) => (
                  <Button
                    key={room.id}
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => {
                      if (tables.length > 0 && !window.confirm("This will replace the current layout. Continue?")) return;
                      applyRoomTemplate(room);
                    }}
                  >
                    {room.name} ({room.width_ft}×{room.height_ft} ft)
                  </Button>
                ))}
              </div>
            </>
          )}
          <Separator orientation="vertical" className="h-6" />
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Background</label>
            <input ref={bgInputRef} type="file" accept="image/*" className="hidden" onChange={handleBgUpload} />
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => bgInputRef.current?.click()} disabled={uploadingBg}>
              {uploadingBg ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Upload className="w-3 h-3 mr-1" />}
              {bgImageUrl ? "Replace" : "Upload"}
            </Button>
            {bgImageUrl && (
              <Button size="sm" variant="ghost" className="h-8 text-xs text-destructive" onClick={() => setBgImageUrl(null)}>
                Remove
              </Button>
            )}
          </div>
          {bgImageUrl && (
            <div className="flex items-center gap-2 min-w-[180px]">
              <label className="text-[11px] text-muted-foreground whitespace-nowrap">Opacity</label>
              <Slider
                value={[bgOpacity * 100]}
                onValueChange={([v]) => setBgOpacity(v / 100)}
                min={5}
                max={100}
                step={5}
                className="w-28"
              />
              <span className="text-[10px] text-muted-foreground w-8 tabular-nums">{Math.round(bgOpacity * 100)}%</span>
            </div>
          )}
        </div>
      )}

      {/* ── Main Area ── */}
      <DndContext sensors={dndSensors} onDragStart={handleGuestDragStart} onDragEnd={handleGuestDragEnd}>
      <div className="flex flex-1 min-h-0">
        {/* ── Left Sidebar ── */}
        <div className="w-72 border-r border-border bg-muted/20 shrink-0 flex flex-col">
          <Tabs value={sidebarTab} onValueChange={(v) => setSidebarTab(v as any)} className="flex flex-col flex-1 min-h-0">
            <TabsList className="grid w-full grid-cols-2 h-9 rounded-none border-b border-border bg-transparent">
              <TabsTrigger value="assets" className="text-[10px] uppercase tracking-wider data-[state=active]:bg-background">Assets</TabsTrigger>
              <TabsTrigger value="guests" className="text-[10px] uppercase tracking-wider data-[state=active]:bg-background">
                <Users className="w-3 h-3 mr-1" /> Guests
              </TabsTrigger>
            </TabsList>

            <TabsContent value="assets" className="flex-1 min-h-0 m-0">
              <ScrollArea className="h-full">
                <div className="px-3 pb-4 pt-2 space-y-1">
                  {ASSET_CATEGORIES.map((cat) => (
                    <Collapsible
                      key={cat.label}
                      open={openCategories[cat.label] ?? false}
                      onOpenChange={() => toggleCategory(cat.label)}
                    >
                      <CollapsibleTrigger className="flex items-center justify-between w-full px-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 hover:text-muted-foreground transition-colors">
                        <span>{cat.label}</span>
                        {openCategories[cat.label] ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="grid grid-cols-2 gap-1.5 pb-2">
                          {cat.items.map((item) => (
                            <button
                              key={item.key}
                              className="flex flex-col items-center gap-1 p-2 rounded-md border border-border/50 bg-background hover:border-accent hover:bg-accent/5 transition-all text-center cursor-grab active:cursor-grabbing"
                              draggable
                              onDragStart={(e) => handleDragStart(e, item.key)}
                              onClick={() => addAsset(item)}
                            >
                              <item.icon className="w-4 h-4 text-muted-foreground" />
                              <span className="text-[10px] text-muted-foreground leading-tight">{item.label}</span>
                            </button>
                          ))}
                          {cat.label === "Tools" && (
                            <>
                              <button
                                className={`flex flex-col items-center gap-1 p-2 rounded-md border transition-all text-center ${measureMode ? "border-primary bg-primary/10" : "border-border/50 bg-background hover:border-accent hover:bg-accent/5"}`}
                                onClick={() => {
                                  setMeasureMode(!measureMode);
                                  if (!measureMode) { setMeasurePoints([]); setDrawingMode(false); setTextMode(false); setSelectedId(null); }
                                }}
                              >
                                <Ruler className={`w-4 h-4 ${measureMode ? "text-primary" : "text-muted-foreground"}`} />
                                <span className="text-[10px] text-muted-foreground leading-tight">{measureMode ? "Done" : "Measure"}</span>
                              </button>
                              <button
                                className={`flex flex-col items-center gap-1 p-2 rounded-md border transition-all text-center ${drawingMode ? "border-primary bg-primary/10" : "border-border/50 bg-background hover:border-accent hover:bg-accent/5"}`}
                                onClick={() => {
                                  if (drawingMode) {
                                    finishDrawing();
                                  } else {
                                    setDrawingMode(true);
                                    setDrawingPoints([]);
                                    setTextMode(false);
                                    setMeasureMode(false);
                                    setSelectedId(null);
                                  }
                                }}
                              >
                                {drawingMode ? <MousePointer className="w-4 h-4 text-primary" /> : <Pen className="w-4 h-4 text-muted-foreground" />}
                                <span className="text-[10px] text-muted-foreground leading-tight">{drawingMode ? "Finish" : "Custom Shape"}</span>
                              </button>
                              <button
                                className={`flex flex-col items-center gap-1 p-2 rounded-md border transition-all text-center ${textMode ? "border-primary bg-primary/10" : "border-border/50 bg-background hover:border-accent hover:bg-accent/5"}`}
                                onClick={() => {
                                  setTextMode(!textMode);
                                  setDrawingMode(false);
                                  setMeasureMode(false);
                                  setSelectedId(null);
                                }}
                              >
                              <Type className={`w-4 h-4 ${textMode ? "text-primary" : "text-muted-foreground"}`} />
                                <span className="text-[10px] text-muted-foreground leading-tight">{textMode ? "Cancel" : "Text Note"}</span>
                              </button>
                              <button
                                className="flex flex-col items-center gap-1 p-2 rounded-md border border-purple-400/50 bg-gradient-to-br from-purple-500/10 to-blue-500/10 hover:from-purple-500/20 hover:to-blue-500/20 transition-all text-center"
                                onClick={() => importInputRef.current?.click()}
                                disabled={importingFloorPlan}
                              >
                                {importingFloorPlan ? <Loader2 className="w-4 h-4 animate-spin text-purple-500" /> : <Wand2 className="w-4 h-4 text-purple-500" />}
                                <span className="text-[10px] leading-tight flex items-center gap-1">{importingFloorPlan ? <span className="text-purple-600">Analyzing...</span> : <><span className="bg-gradient-to-r from-purple-600 to-blue-500 bg-clip-text text-transparent font-medium">AI Import</span> <span className="text-[7px] font-bold px-1 py-0.5 rounded-sm bg-yellow-400/30 text-yellow-700 border border-yellow-400/40 backdrop-blur-md shadow-inner flex items-center gap-0.5"><Zap className="w-2 h-2" />7</span></>}</span>
                              </button>
                              <input ref={importInputRef} type="file" accept="image/*,.pdf" className="hidden" onChange={handleImportFloorPlan} />
                            </>
                          )}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="guests" className="flex-1 min-h-0 m-0 flex flex-col">
              <AdminUnseatZone>
              <div className="px-3 pt-2 pb-2 border-b border-border space-y-2 shrink-0">
                <div className="flex items-center justify-between">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Unseated ({unseatedGuests.length})
                  </h3>
                  <div className="flex items-center gap-1">
                    {eventGuests.length > 0 && (
                      <button onClick={autoSeatGuests} disabled={unseatedGuests.length === 0}
                        className="h-7 px-3 rounded-full text-[10px] font-semibold text-white flex items-center gap-1.5 transition-opacity disabled:opacity-40 bg-gradient-to-r from-[#6366f1] via-[#a855f7] to-[#3b82f6] hover:shadow-md hover:shadow-purple-500/25">
                        <Wand2 className="w-3 h-3" /> Auto-Seat
                      </button>
                    )}
                    {assignedGuestNames.size > 0 && (
                      <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2 text-destructive hover:text-destructive" onClick={clearAllSeats}>
                        <Trash2 className="w-3 h-3 mr-1" /> Unseat All
                      </Button>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                  <Input
                    className="h-7 text-xs pl-7"
                    placeholder="Search guests..."
                    value={guestSearchTerm}
                    onChange={(e) => setGuestSearchTerm(e.target.value)}
                  />
                </div>
              </div>
              <ScrollArea className="flex-1 min-h-0">
                <div className="p-2 space-y-0.5">
                  {(() => {
                    const groups: Record<string, EventGuest[]> = {};
                    filteredUnseated.forEach(g => {
                      const cat = g.category || "General";
                      if (!groups[cat]) groups[cat] = [];
                      groups[cat].push(g);
                    });
                    const sortedKeys = Object.keys(groups).sort();
                    if (sortedKeys.length === 0) {
                      return (
                        <p className="text-[11px] text-muted-foreground text-center py-4">
                          {eventGuests.length === 0 ? "No event guests found." : unseatedGuests.length === 0 ? "All guests seated! 🎉" : "No matching guests"}
                        </p>
                      );
                    }
                    return sortedKeys.map(cat => (
                      <div key={cat} className="mb-2">
                        <div className="flex items-center gap-1.5 px-1 py-1">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: CATEGORY_COLORS[cat] || "#6b7280" }} />
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {cat} ({groups[cat].length})
                          </span>
                        </div>
                        {groups[cat].map(g => (
                          <AdminDraggableGuest key={g.id} guest={g} catColor={CATEGORY_COLORS[g.category] || "#6b7280"} />
                        ))}
                      </div>
                    ));
                  })()}
                </div>
              </ScrollArea>
              </AdminUnseatZone>
            </TabsContent>
          </Tabs>
        </div>

        {/* ── Canvas ── */}
        <div
          className="flex-1 overflow-auto bg-muted/10 flex items-center justify-center p-6"
          onDrop={handleCanvasDrop}
          onDragOver={handleCanvasDragOver}
        >
          <div
            style={{
              width: canvasWidth * zoom,
              height: canvasHeight * zoom,
              minWidth: canvasWidth * zoom,
              minHeight: canvasHeight * zoom,
            }}
            className="border-2 border-border rounded-lg shadow-sm bg-background relative"
          >
            <svg
              ref={canvasRef}
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
              className={`w-full h-full ${drawingMode || textMode || measureMode ? "cursor-crosshair" : "cursor-default"}`}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onClick={handleCanvasClick}
              onDoubleClick={handleCanvasDoubleClick}
            >
              {/* Background Image */}
              {bgImageUrl && (
                <image
                  href={bgImageUrl}
                  x={0} y={0}
                  width={canvasWidth}
                  height={canvasHeight}
                  preserveAspectRatio="xMidYMid slice"
                  opacity={bgOpacity}
                />
              )}

              {/* Grid */}
              {showGrid && (
                <>
                  <defs>
                    <pattern id="grid-main" width={gridSize} height={gridSize} patternUnits="userSpaceOnUse">
                      <path
                        d={`M ${gridSize} 0 L 0 0 0 ${gridSize}`}
                        fill="none"
                        stroke="#ccc"
                        strokeWidth="0.5"
                        opacity="0.4"
                      />
                    </pattern>
                    <pattern id="grid-major" width={gridSize * 5} height={gridSize * 5} patternUnits="userSpaceOnUse">
                      <path
                        d={`M ${gridSize * 5} 0 L 0 0 0 ${gridSize * 5}`}
                        fill="none"
                        stroke="#666"
                        strokeWidth="1.2"
                        opacity="0.4"
                      />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid-main)" />
                  <rect width="100%" height="100%" fill="url(#grid-major)" />
                </>
              )}

              {/* Drawing preview */}
              {drawingMode && drawingPoints.length > 0 && (
                <g>
                  {/* Lines between points */}
                  <polyline
                    points={drawingPoints.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="none"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    strokeDasharray="6 3"
                  />
                  {/* Close line preview */}
                  {drawingPoints.length >= 3 && (
                    <line
                      x1={drawingPoints[drawingPoints.length - 1].x}
                      y1={drawingPoints[drawingPoints.length - 1].y}
                      x2={drawingPoints[0].x}
                      y2={drawingPoints[0].y}
                      stroke="hsl(var(--primary) / 0.3)"
                      strokeWidth={1}
                      strokeDasharray="4 4"
                    />
                  )}
                  {/* Vertex dots */}
                  {drawingPoints.map((p, i) => (
                    <circle
                      key={i}
                      cx={p.x}
                      cy={p.y}
                      r={4}
                      fill="hsl(var(--primary))"
                      stroke="hsl(var(--background))"
                      strokeWidth={2}
                    />
                  ))}
                </g>
              )}

              {/* Objects — structural items (doors/windows) render last for top z-index */}
              {[...tables].sort((a, b) => {
                const STRUCTURAL = ["door-single", "door-double", "window"];
                const aZ = STRUCTURAL.includes(a.category) ? 1 : 0;
                const bZ = STRUCTURAL.includes(b.category) ? 1 : 0;
                return aZ - bZ;
              }).map((table) => {
                const isSelected = table.id === selectedId;
                return (
                  <g
                    key={table.id}
                    transform={`translate(${table.x}, ${table.y}) rotate(${table.rotation})`}
                    onPointerDown={(e) => onPointerDown(e, table)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ cursor: drawingMode ? "crosshair" : "grab" }}
                  >
                    {renderClearance(table)}
                    {renderSeats(table)}
                    {/* Greenery */}
                    {GREENERY_KEYS.includes(table.category) ? (() => {
                      const r = table.radius || 18;
                      if (table.category === "bush-large") {
                        const hw = (table.w || 72) / 2;
                        const hh = (table.h || 18) / 2;
                        return (
                          <g>
                            <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hh} fill={table.color + "30"} stroke="none" />
                            {Array.from({ length: Math.max(3, Math.floor(hw / 12)) }).map((_, i, arr) => {
                              const cx = -hw + (hw * 2) / (arr.length + 1) * (i + 1);
                              return <circle key={i} cx={cx} cy={-hh + 2} r={hh * 0.7} fill={table.color + "25"} stroke="none" />;
                            })}
                          </g>
                        );
                      }
                      if (table.category === "tree") {
                        return (
                          <g>
                            <rect x={-3} y={r * 0.2} width={6} height={r * 0.6} rx={2} fill="#8B6914" stroke="#6B4F12" strokeWidth={1} />
                            <circle cx={0} cy={-r * 0.15} r={r * 0.7} fill={table.color + "40"} stroke="none" />
                            <circle cx={-r * 0.4} cy={r * 0.1} r={r * 0.5} fill={table.color + "35"} stroke="none" />
                            <circle cx={r * 0.4} cy={r * 0.1} r={r * 0.5} fill={table.color + "35"} stroke="none" />
                            <circle cx={0} cy={-r * 0.45} r={r * 0.45} fill={table.color + "30"} stroke="none" />
                          </g>
                        );
                      }
                      return (
                        <g>
                          <circle cx={0} cy={0} r={r} fill={table.color + "35"} stroke="none" />
                          <circle cx={-r * 0.45} cy={-r * 0.3} r={r * 0.55} fill={table.color + "25"} stroke="none" />
                          <circle cx={r * 0.45} cy={-r * 0.25} r={r * 0.5} fill={table.color + "25"} stroke="none" />
                          <circle cx={r * 0.3} cy={r * 0.4} r={r * 0.45} fill={table.color + "20"} stroke="none" />
                          <circle cx={-r * 0.3} cy={r * 0.35} r={r * 0.5} fill={table.color + "20"} stroke="none" />
                        </g>
                      );
                    })() : table.shape === "ceremony-chairs" ? (
                      renderCeremonyChairs(table, isSelected)
                    ) : table.shape === "polygon" ? (() => {
                      const pts = table.points || [];
                      if (pts.length < 3) return null;
                      return (
                        <polygon
                          points={pts.map((p) => `${p.x},${p.y}`).join(" ")}
                          fill={table.fillColor || table.color + "18"}
                          stroke={isSelected ? "hsl(var(--primary))" : (table.strokeColor || table.color)}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                          strokeLinejoin="round"
                        />
                      );
                    })() : table.category === "door-single" || table.category === "door-double" ? (() => {
                      const tw = table.w || 36;
                      const half = tw / 2;
                      const arcR = half;
                      return (
                        <>
                          {/* Door frame */}
                          <rect x={-half} y={-3} width={tw} height={6} rx={1} fill="hsl(var(--foreground) / 0.12)" stroke={isSelected ? "hsl(var(--primary))" : "hsl(var(--foreground) / 0.4)"} strokeWidth={isSelected ? 2 : 1.5} />
                          {/* Swing arc */}
                          <path d={`M ${-half} -3 A ${arcR} ${arcR} 0 0 1 ${-half + arcR} ${-3 - arcR}`} fill="none" stroke="hsl(var(--foreground) / 0.2)" strokeWidth={1} strokeDasharray="3 2" />
                          {table.category === "door-double" && (
                            <path d={`M ${half} -3 A ${arcR} ${arcR} 0 0 0 ${half - arcR} ${-3 - arcR}`} fill="none" stroke="hsl(var(--foreground) / 0.2)" strokeWidth={1} strokeDasharray="3 2" />
                          )}
                        </>
                      );
                    })() : table.category === "window" ? (() => {
                      const tw = table.w || 48;
                      const half = tw / 2;
                      return (
                        <>
                          {/* Window frame */}
                          <rect x={-half} y={-3} width={tw} height={6} rx={1} fill="hsl(210 80% 65% / 0.2)" stroke={isSelected ? "hsl(var(--primary))" : "hsl(210 80% 55% / 0.6)"} strokeWidth={isSelected ? 2 : 1.5} />
                          {/* Center divider */}
                          <line x1={0} y1={-3} x2={0} y2={3} stroke="hsl(210 80% 55% / 0.4)" strokeWidth={1} />
                          {/* Glass lines */}
                          <line x1={-half + 4} y1={0} x2={-4} y2={0} stroke="hsl(210 80% 65% / 0.3)" strokeWidth={0.5} />
                          <line x1={4} y1={0} x2={half - 4} y2={0} stroke="hsl(210 80% 65% / 0.3)" strokeWidth={0.5} />
                        </>
                      );
                    })() : table.category === "chair" ? (
                      renderStandaloneChair(table, isSelected)
                    ) : table.shape === "triangle" ? (
                      <polygon
                        points={(() => {
                          const r = table.radius || 24;
                          return `0,${-r} ${r},${r} ${-r},${r}`;
                        })()}
                        fill={table.color + "18"}
                        stroke={isSelected ? "hsl(var(--primary))" : "none"}
                        strokeWidth={isSelected ? 2.5 : 0}
                        strokeLinejoin="round"
                      />
                    ) : table.shape === "round" || table.shape === "highboy" ? (
                      <circle
                        r={table.radius || 30}
                        fill={table.color + "18"}
                        stroke={isSelected ? "hsl(var(--primary))" : "none"}
                        strokeWidth={isSelected ? 2.5 : 0}
                      />
                    ) : (
                      <rect
                        x={-((table.w || 80) / 2)}
                        y={-((table.h || 50) / 2)}
                        width={table.w || 80}
                        height={table.h || 50}
                        rx={3}
                        fill={table.color + "18"}
                        stroke={isSelected ? "hsl(var(--primary))" : "none"}
                        strokeWidth={isSelected ? 2.5 : 0}
                      />
                    )}
                    {!["door-single", "door-double", "window"].includes(table.category) && (
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={10}
                        fontWeight={500}
                        fill="hsl(var(--foreground))"
                        style={{ pointerEvents: "none", userSelect: "none" }}
                      >
                        {table.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* ── Text Labels ── */}
              {textLabels.map((lbl) => {
                const isLabelSelected = lbl.id === selectedLabelId;
                return (
                  <g
                    key={lbl.id}
                    transform={`translate(${lbl.x}, ${lbl.y}) rotate(${lbl.rotation})`}
                    style={{ cursor: "grab" }}
                    onPointerDown={(e) => {
                      if (drawingMode || textMode) return;
                      e.stopPropagation();
                      e.preventDefault();
                      const pt = getSVGPoint(e as any);
                      textDragRef.current = { id: lbl.id, offsetX: pt.x - lbl.x, offsetY: pt.y - lbl.y };
                      setSelectedLabelId(lbl.id);
                      setSelectedId(null);
                      justSelectedRef.current = true;
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isLabelSelected && (
                      <rect
                        x={-4}
                        y={-lbl.fontSize}
                        width={lbl.text.length * lbl.fontSize * 0.6 + 8}
                        height={lbl.fontSize + 8}
                        fill="none"
                        stroke="hsl(var(--primary))"
                        strokeWidth={1}
                        strokeDasharray="4 2"
                        rx={2}
                      />
                    )}
                    <text
                      fontSize={lbl.fontSize}
                      fontWeight={500}
                      fill="hsl(var(--foreground))"
                      style={{ userSelect: "none" }}
                    >
                      {lbl.text}
                    </text>
                  </g>
                );
              })}

              {/* ── Measure Line ── */}
              {measurePoints.length >= 1 && (() => {
                const p1 = measurePoints[0];
                const p2 = measurePoints[1];
                if (!p2) {
                  return (
                    <circle cx={p1.x} cy={p1.y} r={4} fill="hsl(var(--primary))" fillOpacity={0.7} stroke="hsl(var(--primary))" strokeWidth={1.5} />
                  );
                }
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const ft = (dist / 12).toFixed(1).replace(/\.0$/, "");
                const mx = (p1.x + p2.x) / 2;
                const my = (p1.y + p2.y) / 2;
                const angle = Math.atan2(dy, dx) * (180 / Math.PI);
                const tickH = 6;
                const cos = dx / dist;
                const sin = dy / dist;
                return (
                  <g>
                    {/* Main line */}
                    <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="hsl(var(--primary))" strokeWidth={1.5} strokeDasharray="6 3" />
                    {/* End ticks perpendicular to line */}
                    <line x1={p1.x - sin * tickH} y1={p1.y + cos * tickH} x2={p1.x + sin * tickH} y2={p1.y - cos * tickH} stroke="hsl(var(--primary))" strokeWidth={1.5} />
                    <line x1={p2.x - sin * tickH} y1={p2.y + cos * tickH} x2={p2.x + sin * tickH} y2={p2.y - cos * tickH} stroke="hsl(var(--primary))" strokeWidth={1.5} />
                    {/* Distance label */}
                    <g transform={`translate(${mx}, ${my})`}>
                      <rect x={-20} y={-18} width={40} height={14} rx={3} fill="hsl(var(--background))" stroke="hsl(var(--primary) / 0.4)" strokeWidth={0.8} />
                      <text textAnchor="middle" y={-8} fontSize={9} fontWeight={600} fill="hsl(var(--primary))" style={{ pointerEvents: "none", userSelect: "none" }}>
                        {ft} ft
                      </text>
                    </g>
                    {/* Click points */}
                    <circle cx={p1.x} cy={p1.y} r={3} fill="hsl(var(--primary))" />
                    <circle cx={p2.x} cy={p2.y} r={3} fill="hsl(var(--primary))" />
                  </g>
                );
              })()}

              {/* ── Canvas Legend ── */}
              {(() => {
                // Collect all active flags across all tables
                const activeFlags = new Set<SeatFlag>();
                tables.forEach(t => {
                  if (t.seatFlags) {
                    Object.values(t.seatFlags).forEach(flags => {
                      flags.forEach(f => activeFlags.add(f));
                    });
                  }
                });
                if (activeFlags.size === 0) return null;
                const flagArr = SEAT_FLAGS.filter(f => activeFlags.has(f.key));
                const lx = 12;
                const ly = canvasHeight - 12 - flagArr.length * 18;
                return (
                  <g>
                    <rect
                      x={lx - 4} y={ly - 20}
                      width={120} height={flagArr.length * 18 + 28}
                      rx={6}
                      fill="white" fillOpacity={0.92}
                      stroke="#ddd" strokeWidth={0.8}
                    />
                    <text x={lx + 2} y={ly - 6} fontSize={9} fontWeight={600} fill="#131919">Legend</text>
                    {flagArr.map((flag, idx) => (
                      <g key={flag.key} transform={`translate(${lx + 2}, ${ly + idx * 18 + 8})`}>
                        <circle cx={6} cy={0} r={5} fill={flag.color + "40"} stroke={flag.color} strokeWidth={0.8} />
                        <text x={16} y={0} fontSize={8} fill="#555" dominantBaseline="central" style={{ userSelect: "none" }}>
                          {flag.emoji} {flag.label}
                        </text>
                      </g>
                    ))}
                  </g>
                );
              })()}
            </svg>
            {/* HTML droppable overlays for each seat */}
            {sidebarTab === "guests" && getSeatPositions().map(seat => {
              const size = 20 * zoom;
              return (
                <AdminDroppableSeatOverlay
                  key={seat.id}
                  seatId={seat.id}
                  occupied={!!seat.guestName}
                  tableId={seat.tableId}
                  seatIdx={seat.seatIdx}
                  guestName={seat.guestName}
                  style={{
                    left: seat.x * zoom - size / 2,
                    top: seat.y * zoom - size / 2,
                    width: size,
                    height: size,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* ── Right Sidebar: Inspector ── */}
        <div className="w-72 border-l border-border bg-muted/20 shrink-0 flex flex-col">
          {/* Seat Stats Banner */}
          {plan.trip_id && (() => {
            const totalSeats = tables.reduce((a, t) => a + getTableSeatCount(t), 0);
            const confirmedCount = eventGuests.length;
            const diff = totalSeats - confirmedCount;
            const isOver = diff < 0;
            const isExact = diff === 0;
            const pct = totalSeats > 0 ? Math.min(100, Math.round((confirmedCount / totalSeats) * 100)) : 0;
            return (
              <div className="px-4 pt-3 pb-2 border-b border-border space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Capacity</span>
                  </div>
                  {!isExact ? (
                    <span className={`text-[10px] font-medium ${isOver ? "text-destructive" : "text-amber-500"}`}>
                      {isOver ? `${Math.abs(diff)} over` : `${diff} open`}
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-emerald-500">✓ Full</span>
                  )}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{confirmedCount} confirmed</span>
                  <span className="text-muted-foreground">{totalSeats} seats</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${isOver ? "bg-destructive" : isExact ? "bg-emerald-500" : "bg-amber-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Seat Color Mode + Legend */}
          {plan.trip_id && eventGuests.length > 0 && (
            <div className="px-4 py-2.5 border-b border-border space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Seat Colors</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {([
                  { key: "category" as const, label: "Category" },
                  { key: "vip" as const, label: "VIP Status" },
                  { key: "rsvp" as const, label: "RSVP Status" },
                  { key: "meal" as const, label: "Meal Choice" },
                ] as const).map(opt => (
                  <label key={opt.key} className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      name="seatColorMode"
                      checked={seatColorMode === opt.key}
                      onChange={() => setSeatColorMode(opt.key)}
                      className="w-3 h-3 accent-accent"
                    />
                    <span className="text-[10px] text-muted-foreground">{opt.label}</span>
                  </label>
                ))}
              </div>
              {/* Dynamic Legend */}
              <div className="space-y-0.5 pt-1">
                {seatColorMode === "category" && Object.entries(CATEGORY_COLORS).map(([k, c]) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c }} />
                    <span className="text-[9px] text-muted-foreground">{k}</span>
                  </div>
                ))}
                {seatColorMode === "vip" && Object.entries(VIP_COLORS).map(([k, c]) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c }} />
                    <span className="text-[9px] text-muted-foreground">{k}</span>
                  </div>
                ))}
                {seatColorMode === "rsvp" && Object.entries(RSVP_COLORS).map(([k, c]) => (
                  <div key={k} className="flex items-center gap-1.5 capitalize">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c }} />
                    <span className="text-[9px] text-muted-foreground">{k}</span>
                  </div>
                ))}
                {seatColorMode === "meal" && Object.entries(mealColorMap).map(([k, c]) => (
                  <div key={k} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c }} />
                    <span className="text-[9px] text-muted-foreground">{k}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="px-4 pt-2 pb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Properties</p>
          </div>
          <ScrollArea className="flex-1">
            <div className="px-4 pb-4">
              {/* Text Label Properties */}
              {selectedLabelId && (() => {
                const lbl = textLabels.find(l => l.id === selectedLabelId);
                if (!lbl) return null;
                return (
                  <div className="space-y-4">
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Text</label>
                      <Input
                        className="h-8 text-sm"
                        value={lbl.text}
                        onChange={(e) => setTextLabels(prev => prev.map(l => l.id === lbl.id ? { ...l, text: e.target.value } : l))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Font Size</label>
                      <NumericInput
                        value={lbl.fontSize}
                        min={8} max={72}
                        onChange={(v) => setTextLabels(prev => prev.map(l => l.id === lbl.id ? { ...l, fontSize: v } : l))}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Rotation</label>
                      <div className="flex gap-2">
                        <NumericInput className="h-8 text-sm flex-1" step={15}
                          value={lbl.rotation}
                          onChange={(v) => setTextLabels(prev => prev.map(l => l.id === lbl.id ? { ...l, rotation: v } : l))}
                        />
                        <Button size="icon" variant="outline" className="h-8 w-8"
                          onClick={() => setTextLabels(prev => prev.map(l => l.id === lbl.id ? { ...l, rotation: (l.rotation + 45) % 360 } : l))}>
                          <RotateCw className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-muted-foreground/60 mb-0.5 block">X</label>
                        <NumericInput value={Math.round(lbl.x)}
                          onChange={(v) => setTextLabels(prev => prev.map(l => l.id === lbl.id ? { ...l, x: v } : l))} />
                      </div>
                      <div>
                        <label className="text-[9px] text-muted-foreground/60 mb-0.5 block">Y</label>
                        <NumericInput value={Math.round(lbl.y)}
                          onChange={(v) => setTextLabels(prev => prev.map(l => l.id === lbl.id ? { ...l, y: v } : l))} />
                      </div>
                    </div>
                    <Separator />
                    <Button size="sm" variant="destructive" className="w-full" onClick={() => {
                      setTextLabels(prev => prev.filter(l => l.id !== lbl.id));
                      setSelectedLabelId(null);
                    }}>
                      <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete Label
                    </Button>
                  </div>
                );
              })()}
              {!selectedLabelId && selected ? (
                <div className="space-y-4">
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Label</label>
                    <Input
                      className="h-8 text-sm"
                      value={selected.label}
                      onChange={(e) => updateTable(selected.id, { label: e.target.value })}
                    />
                  </div>

                  {selected.shape === "ceremony-chairs" && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-muted-foreground mb-1 block">Rows</label>
                          <NumericInput min={1} max={50}
                            value={selected.chairRows || 5}
                            onChange={(v) => updateTable(selected.id, { chairRows: v })}
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-muted-foreground mb-1 block">Chairs / Row</label>
                          <NumericInput min={1} max={50}
                            value={selected.chairCols || 8}
                            onChange={(v) => updateTable(selected.id, { chairCols: v })}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Curvature</label>
                        <div className="flex items-center gap-2">
                          <Slider
                            value={[(selected.curvature || 0) * 100]}
                            onValueChange={([v]) => updateTable(selected.id, { curvature: v / 100 })}
                            min={0}
                            max={100}
                            step={5}
                            className="flex-1"
                          />
                          <span className="text-[10px] text-muted-foreground w-8 tabular-nums">{Math.round((selected.curvature || 0) * 100)}%</span>
                        </div>
                        <p className="text-[9px] text-muted-foreground/60 mt-1">0% = flat rows, 100% = tight arc</p>
                      </div>
                    </>
                  )}

                  {(selected.seats > 0 || ["round", "rect", "highboy"].includes(selected.shape)) && selected.shape !== "ceremony-chairs" && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Seats</label>
                      <NumericInput min={0} max={20}
                        value={selected.seats}
                        onChange={(v) => updateTable(selected.id, { seats: v })}
                      />
                    </div>
                    )}

                  {/* Table Category Tags */}
                  {(selected.seats > 0 || ["round", "rect", "highboy"].includes(selected.shape)) && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1.5 block">Guest Categories</label>
                      <p className="text-[9px] text-muted-foreground/60 mb-2">Auto-seat will prioritize placing guests from these categories at this table.</p>
                      <div className="flex flex-wrap gap-1.5">
                        {Object.entries(CATEGORY_COLORS).map(([cat, color]) => {
                          const active = selected.tableTags?.includes(cat);
                          return (
                            <button
                              key={cat}
                              onClick={() => {
                                const current = selected.tableTags || [];
                                const next = active ? current.filter(c => c !== cat) : [...current, cat];
                                updateTable(selected.id, { tableTags: next });
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-all ${active ? "text-white border-transparent" : "text-muted-foreground border-border hover:border-muted-foreground/40"}`}
                              style={active ? { backgroundColor: color } : {}}
                            >
                              {cat}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Asymmetric seating toggles */}
                  {selected.shape === "rect" && (selected.seats > 0 || true) && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1.5 block">Seat Sides</label>
                      <div className="flex flex-wrap gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={selected.sideTop !== false}
                            onChange={(e) => updateTable(selected.id, { sideTop: e.target.checked })}
                            className="rounded border-border" />
                          Top
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={selected.sideBottom !== false}
                            onChange={(e) => updateTable(selected.id, { sideBottom: e.target.checked })}
                            className="rounded border-border" />
                          Bottom
                        </label>
                      </div>
                      <div className="flex gap-3 mt-2">
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={!!selected.headLeft}
                            onChange={(e) => updateTable(selected.id, { headLeft: e.target.checked })}
                            className="rounded border-border" />
                          Left End
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input type="checkbox" checked={!!selected.headRight}
                            onChange={(e) => updateTable(selected.id, { headRight: e.target.checked })}
                            className="rounded border-border" />
                          Right End
                        </label>
                      </div>
                    </div>
                  )}

                  {(selected.shape === "round" || selected.shape === "highboy" || selected.shape === "triangle") && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Radius</label>
                      <NumericInput min={10} max={200}
                        value={selected.radius || 30}
                        onChange={(v) => updateTable(selected.id, { radius: v })}
                      />
                    </div>
                  )}

                  {selected.shape === "rect" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Width</label>
                        <NumericInput min={10}
                          value={selected.w || 80}
                          onChange={(v) => updateTable(selected.id, { w: v })}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Height</label>
                        <NumericInput min={10}
                          value={selected.h || 50}
                          onChange={(v) => updateTable(selected.id, { h: v })}
                        />
                      </div>
                    </div>
                  )}

                  {/* Polygon shape controls */}
                  {selected.shape === "polygon" && (
                    <div className="space-y-3">
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Vertices</label>
                        <p className="text-xs text-muted-foreground">{selected.points?.length || 0} points</p>
                      </div>

                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1.5 block">Fill Color</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={(() => {
                              const fc = selected.fillColor || selected.color || TABLE_COLORS[0];
                              // strip alpha suffix if present
                              return fc.replace(/[0-9a-f]{2}$/i, "").length === 7 ? fc.slice(0, 7) : fc.startsWith("#") ? fc.slice(0, 7) : "#cccccc";
                            })()}
                            onChange={(e) => updateTable(selected.id, { fillColor: e.target.value + "30" })}
                            className="w-8 h-8 rounded border border-border cursor-pointer bg-transparent p-0"
                          />
                          <Input
                            className="h-8 text-xs flex-1 font-mono"
                            value={selected.fillColor || (selected.color || TABLE_COLORS[0]) + "18"}
                            onChange={(e) => updateTable(selected.id, { fillColor: e.target.value })}
                            placeholder="#color + opacity"
                          />
                        </div>
                        <div className="flex gap-1 mt-1.5 flex-wrap">
                          {["18", "30", "50", "80", "cc", "ff"].map((alpha) => (
                            <button
                              key={alpha}
                              className="text-[9px] px-1.5 py-0.5 rounded border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              onClick={() => {
                                const base = (selected.strokeColor || selected.color || TABLE_COLORS[0]).replace(/[0-9a-f]{2}$/i, "").slice(0, 7);
                                updateTable(selected.id, { fillColor: base + alpha });
                              }}
                            >
                              {Math.round((parseInt(alpha, 16) / 255) * 100)}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1.5 block">Stroke Color</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={(() => {
                              const sc = selected.strokeColor || selected.color || TABLE_COLORS[0];
                              return sc.startsWith("#") && sc.length >= 7 ? sc.slice(0, 7) : "#cccccc";
                            })()}
                            onChange={(e) => updateTable(selected.id, { strokeColor: e.target.value })}
                            className="w-8 h-8 rounded border border-border cursor-pointer bg-transparent p-0"
                          />
                          <Input
                            className="h-8 text-xs flex-1 font-mono"
                            value={selected.strokeColor || selected.color || TABLE_COLORS[0]}
                            onChange={(e) => updateTable(selected.id, { strokeColor: e.target.value })}
                            placeholder="#stroke color"
                          />
                        </div>
                        <div className="flex gap-1 mt-1.5 flex-wrap">
                          {TABLE_COLORS.map((c) => (
                            <button
                              key={c}
                              className={`w-5 h-5 rounded-full border-2 transition-all ${selected.strokeColor === c ? "border-foreground scale-110" : "border-transparent"}`}
                              style={{ backgroundColor: c }}
                              onClick={() => updateTable(selected.id, { strokeColor: c, fillColor: c + "30" })}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Rotation</label>
                    <div className="flex gap-2">
                      <NumericInput className="h-8 text-sm flex-1" step={15}
                        value={selected.rotation}
                        onChange={(v) => updateTable(selected.id, { rotation: v })}
                      />
                      <Button size="icon" variant="outline" className="h-8 w-8"
                        onClick={() => updateTable(selected.id, { rotation: (selected.rotation + 45) % 360 })}>
                        <RotateCw className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Position</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-muted-foreground/60 mb-0.5 block">X</label>
                        <NumericInput
                          value={Math.round(selected.x)}
                          onChange={(v) => updateTable(selected.id, { x: v })}
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-muted-foreground/60 mb-0.5 block">Y</label>
                        <NumericInput
                          value={Math.round(selected.y)}
                          onChange={(v) => updateTable(selected.id, { y: v })}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1.5 block">Color</label>
                    <div className="flex gap-1.5 flex-wrap">
                      {TABLE_COLORS.map((c) => (
                        <button
                          key={c}
                          className={`w-6 h-6 rounded-full border-2 transition-all ${selected.color === c ? "border-foreground scale-110" : "border-transparent"}`}
                          style={{ backgroundColor: c }}
                          onClick={() => updateTable(selected.id, { color: c })}
                        />
                      ))}
                    </div>
                  </div>

                  <Separator />

                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" variant="outline" className="w-full" onClick={duplicateSelected}>
                      <Copy className="w-3.5 h-3.5 mr-1" /> Duplicate
                    </Button>
                    <Button size="sm" variant="destructive" className="w-full" onClick={deleteSelected}>
                      <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                    </Button>
                  </div>
                </div>
              ) : !selectedLabelId ? (
                <div className="text-center py-8">
                  <p className="text-xs text-muted-foreground">
                    Select an element on the canvas to edit its properties.
                  </p>
                </div>
              ) : null}
            </div>
          </ScrollArea>

          {/* Stats footer */}
          <div className="border-t border-border px-4 py-2.5">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>{tables.filter((t) => t.seats > 0).length} tables</span>
              <span>{tables.filter((t) => t.seats <= 0 && t.shape !== "ceremony-chairs").length} objects</span>
              <span>{tables.reduce((a, t) => a + getTableSeatCount(t), 0)} seats</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Export Options Dialog ── */}
      <Dialog open={showExportDialog} onOpenChange={setShowExportDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Export Floor Plan</DialogTitle>
            <DialogDescription>Choose what to include in the exported image.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowGrid} onCheckedChange={(v) => setExportShowGrid(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Grid</p>
                <p className="text-xs text-muted-foreground">Include the grid overlay</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowSafety} onCheckedChange={(v) => setExportShowSafety(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Safety Clearance</p>
                <p className="text-xs text-muted-foreground">Include 3ft clearance rings</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowGuestNames} onCheckedChange={(v) => setExportShowGuestNames(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Guest Names</p>
                <p className="text-xs text-muted-foreground">Display guest names on seats</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowMealIcons} onCheckedChange={(v) => setExportShowMealIcons(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Meal Icons</p>
                <p className="text-xs text-muted-foreground">Display dietary/meal indicators on seats</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowTableNumbers} onCheckedChange={(v) => setExportShowTableNumbers(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Table Numbers</p>
                <p className="text-xs text-muted-foreground">Display table labels on the plan</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowLabels} onCheckedChange={(v) => setExportShowLabels(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Custom Labels</p>
                <p className="text-xs text-muted-foreground">Include text annotations</p>
              </div>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <Checkbox checked={exportShowGuests} onCheckedChange={(v) => setExportShowGuests(!!v)} />
              <div>
                <p className="text-sm font-medium">Show Guest Seating List</p>
                <p className="text-xs text-muted-foreground">Include full guest list below the plan</p>
              </div>
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowExportDialog(false)}>Cancel</Button>
            <Button onClick={() => {
              setShowExportDialog(false);
              exportPDF({ showGrid: exportShowGrid, showSafety: exportShowSafety, showGuests: exportShowGuests });
            }}>
              <Download className="w-3.5 h-3.5 mr-1" /> Export
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Save to Vendor Dialog ── */}
      <Dialog open={showSaveToVendor} onOpenChange={setShowSaveToVendor}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save as Venue Template</DialogTitle>
            <DialogDescription>Save this layout as a reusable room template for a location vendor.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Template Name</label>
              <Input
                value={roomTemplateName}
                onChange={(e) => setRoomTemplateName(e.target.value)}
                placeholder="e.g. Grand Ballroom"
              />
            </div>
            <div>
              <label className="text-sm font-medium mb-1.5 block">Location Vendor</label>
              {locationVendors.length === 0 ? (
                <p className="text-sm text-muted-foreground">No location vendors found. Add a vendor with type "Location" first.</p>
              ) : (
                <Select value={selectedVendorId} onValueChange={setSelectedVendorId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a venue..." />
                  </SelectTrigger>
                  <SelectContent>
                    {locationVendors.map((v) => (
                      <SelectItem key={v.id} value={v.id}>{v.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-3">
              <p>Dimensions: {Math.round(canvasWidth / 12)} × {Math.round(canvasHeight / 12)} ft</p>
              <p>{tables.length} objects · {tables.reduce((a, t) => a + getTableSeatCount(t), 0)} seats</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveToVendor(false)}>Cancel</Button>
            <Button
              onClick={handleSaveToVendor}
              disabled={!selectedVendorId || !roomTemplateName.trim() || savingToVendor}
            >
              {savingToVendor ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <BookmarkPlus className="w-3.5 h-3.5 mr-1" />}
              Save Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DnD Drag Overlay */}
      <DragOverlay>
        {activeDragGuest && (
          <div className="px-3 py-2 rounded-md border border-primary bg-primary/10 shadow-lg text-xs font-medium">
            {activeDragGuest.name}
          </div>
        )}
      </DragOverlay>

      {/* Unseat Confirmation */}
      <Dialog open={showUnseatConfirm} onOpenChange={setShowUnseatConfirm}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Unseat Guest?</DialogTitle>
            <DialogDescription>
              Are you sure you want to unseat <strong>{pendingUnseat?.guestName}</strong>? They will be returned to the unseated list.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowUnseatConfirm(false); setPendingUnseat(null); }}>Cancel</Button>
            <Button variant="destructive" onClick={confirmUnseat}>Unseat</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </DndContext>
      <QuoTopUpModal open={showQuoTopUp} onOpenChange={setShowQuoTopUp} requiredQuos={7} />
    </div>
  );
};

export default SeatingPlanBuilder;
