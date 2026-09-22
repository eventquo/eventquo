import { useState, useRef, useCallback, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  DndContext, DragOverlay, useDraggable, useDroppable,
  PointerSensor, useSensor, useSensors, DragStartEvent, DragEndEvent,
} from "@dnd-kit/core";
import {
  Users, Search, Loader2, ZoomIn, ZoomOut, Wand2,
  UtensilsCrossed, AlertTriangle, Star, ChevronLeft, ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

/* ─── Types ─── */
type SeatFlag = "child" | "wheelchair" | "dietary" | "vip" | "plusone";
const SEAT_FLAGS: { key: SeatFlag; label: string; emoji: string; color: string }[] = [
  { key: "child", label: "Child", emoji: "👶", color: "#f59e0b" },
  { key: "wheelchair", label: "Wheelchair", emoji: "♿", color: "#3b82f6" },
  { key: "dietary", label: "Dietary", emoji: "🍽️", color: "#10b981" },
  { key: "vip", label: "VIP", emoji: "⭐", color: "#8b5cf6" },
  { key: "plusone", label: "+1", emoji: "👥", color: "#ec4899" },
];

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
  curvature?: number;
  seatNames?: Record<number, string>;
  seatFlags?: Record<number, SeatFlag[]>;
  sideTop?: boolean;
  sideBottom?: boolean;
  points?: { x: number; y: number }[];
  fillColor?: string;
  strokeColor?: string;
}

interface EventGuest {
  id: string;
  name: string;
  email: string | null;
  category: string;
  status: string;
  notes: string | null;
  custom_fields: Record<string, string>;
}

const CATEGORY_COLORS: Record<string, string> = {
  VIP: "#eab308", Family: "#3b82f6", Child: "#f59e0b", Company: "#8b5cf6",
  Friend: "#10b981", General: "#6b7280", Colleague: "#06b6d4", "Plus One": "#ec4899",
};
const RSVP_COLORS: Record<string, string> = { confirmed: "#10b981", pending: "#6b7280", declined: "#ef4444" };
const VIP_COLORS: Record<string, string> = { VIP: "#8b5cf6", General: "#6b7280" };
const MEAL_PALETTE = ["#8b5cf6", "#ef4444", "#eab308", "#f97316", "#10b981", "#3b82f6", "#ec4899", "#06b6d4"];
type SeatColorMode = "category" | "vip" | "rsvp" | "meal";

const GREENERY_KEYS = ["bush-round", "bush-large", "bush-small", "tree"];

const CHAIR_PATH = (size: number) => {
  const half = size / 2;
  return `M ${-half} ${half} L ${half} ${half} L ${half} ${-half * 0.3} Q ${half} ${-half} 0 ${-half * 1.1} Q ${-half} ${-half} ${-half} ${-half * 0.3} Z`;
};

/* ─── Draggable Guest Card ─── */
const DraggableGuest = ({ guest }: { guest: EventGuest }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `guest-${guest.id}`,
    data: { type: "guest", guest },
  });
  const catColor = CATEGORY_COLORS[guest.category] || "#6b7280";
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

/* ─── Droppable Seat (HTML overlay) — also draggable when occupied ─── */
const DroppableSeatOverlay = ({
  seatId,
  style,
  occupied,
  tableId,
  seatIdx,
  guestName,
}: {
  seatId: string;
  style: React.CSSProperties;
  occupied?: boolean;
  tableId?: string;
  seatIdx?: number;
  guestName?: string;
}) => {
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: seatId });
  const { attributes, listeners, setNodeRef: setDragRef, isDragging } = useDraggable({
    id: `seated-${seatId}`,
    disabled: !occupied,
    data: {
      type: "seated-guest",
      tableId,
      seatIdx,
      guestName,
    },
  });

  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      setDropRef(node);
      setDragRef(node);
    },
    [setDropRef, setDragRef],
  );

  return (
    <div
      ref={ref}
      style={{ ...style, opacity: isDragging ? 0.4 : 1 }}
      className={`absolute rounded-full transition-all ${
        occupied ? "cursor-grab pointer-events-auto" : "pointer-events-auto"
      } ${isOver ? "ring-2 ring-primary bg-primary/20" : ""}`}
      {...(occupied ? { ...attributes, ...listeners } : {})}
    />
  );
};

/* ─── Main Component ─── */
interface ClientFloorPlanViewProps {
  planId: string;
  tripId: string;
}

const ClientFloorPlanView = ({ planId, tripId }: ClientFloorPlanViewProps) => {
  const { clientId } = useClientPortal();
  const [tables, setTables] = useState<TableItem[]>([]);
  const [canvasWidth, setCanvasWidth] = useState(1200);
  const [canvasHeight, setCanvasHeight] = useState(800);
  const [bgImageUrl, setBgImageUrl] = useState<string | null>(null);
  const [bgOpacity, setBgOpacity] = useState(0.3);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showUnseatConfirm, setShowUnseatConfirm] = useState(false);
  const [pendingUnseat, setPendingUnseat] = useState<{ tableId: string; seatIdx: number; guestName: string } | null>(null);
  const [eventGuests, setEventGuests] = useState<EventGuest[]>([]);
  const [activeDragGuest, setActiveDragGuest] = useState<EventGuest | null>(null);
  const [seatColorMode, setSeatColorMode] = useState<SeatColorMode>("category");

  const canvasRef = useRef<SVGSVGElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  // Load plan data
  useEffect(() => {
    const load = async () => {
      const { data } = await (supabase
        .from("seating_plans" as any)
        .select("*")
        .eq("id", planId)
        .single() as any);
      if (data) {
        setTables(data.canvas_data?.tables || []);
        setCanvasWidth(data.width || 1200);
        setCanvasHeight(data.height || 800);
        setBgImageUrl(data.canvas_data?.bgImageUrl || null);
        setBgOpacity(data.canvas_data?.bgOpacity ?? 0.3);
      }
      setLoading(false);
    };
    load();
  }, [planId]);

  // Load event guests
  useEffect(() => {
    if (!tripId) return;
    (async () => {
      const { data } = await (supabase.from("event_guests" as any).select("*").eq("event_id", tripId).eq("status", "confirmed").order("name") as any);
      setEventGuests((data as EventGuest[]) || []);
    })();
  }, [tripId]);

  // Derive unseated guests
  const assignedNames = new Set<string>();
  tables.forEach(t => {
    if (t.seatNames) Object.values(t.seatNames).forEach(n => { if (n) assignedNames.add(n); });
  });
  const unseatedGuests = eventGuests.filter(g => !assignedNames.has(g.name));
  const filteredUnseated = unseatedGuests.filter(g =>
    g.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    g.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getTableSeatCount = (t: TableItem) => {
    if (t.shape === "ceremony-chairs") return (t.chairRows || 5) * (t.chairCols || 8);
    return t.seats + (t.headLeft ? 1 : 0) + (t.headRight ? 1 : 0);
  };

  const seatedTables = tables.filter(t => t.seats > 0 || t.shape === "ceremony-chairs");

  // Save to DB
  const savePlan = async (updatedTables: TableItem[]) => {
    setSaving(true);
    await (supabase
      .from("seating_plans" as any)
      .update({
        canvas_data: { tables: updatedTables, bgImageUrl, bgOpacity, canvasWidth, canvasHeight },
      })
      .eq("id", planId) as any);
    setSaving(false);
  };

  // DnD handlers
  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current;
    if (data?.type === "guest") {
      setActiveDragGuest(data.guest);
    } else if (data?.type === "seated-guest") {
      // Create a synthetic guest for the overlay
      setActiveDragGuest({ id: "", name: data.guestName, email: null, category: "", status: "", notes: null, custom_fields: {} });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragGuest(null);
    const { active, over } = event;
    if (!over) return;

    const activeData = active.data.current;
    const overId = String(over.id);

    // Dropping guest onto a seat (id format: "seat-{uuid}-{seatIdx}")
    if (activeData?.type === "guest" && overId.startsWith("seat-")) {
      const withoutPrefix = overId.slice(5); // remove "seat-"
      const lastDash = withoutPrefix.lastIndexOf("-");
      const tableId = withoutPrefix.slice(0, lastDash);
      const seatIdx = parseInt(withoutPrefix.slice(lastDash + 1));
      const guest = activeData.guest as EventGuest;

      const updated = tables.map(t => {
        if (t.id === tableId) {
          const newNames = { ...(t.seatNames || {}), [seatIdx]: guest.name };
          return { ...t, seatNames: newNames };
        }
        return t;
      });
      setTables(updated);
      savePlan(updated);
      toast.success(`Seated ${guest.name}`);
    }

    // Dropping onto unseat zone
    if (overId === "unseat-zone" && activeData?.type === "seated-guest") {
      const { tableId, seatIdx, guestName } = activeData;
      setPendingUnseat({ tableId, seatIdx, guestName });
      setShowUnseatConfirm(true);
    }
  };

  const confirmUnseat = () => {
    if (!pendingUnseat) return;
    const { tableId, seatIdx } = pendingUnseat;
    const updated = tables.map(t => {
      if (t.id === tableId) {
        const newNames = { ...(t.seatNames || {}) };
        delete newNames[seatIdx];
        return { ...t, seatNames: newNames };
      }
      return t;
    });
    setTables(updated);
    savePlan(updated);
    toast.success(`Unseated ${pendingUnseat.guestName}`);
    setShowUnseatConfirm(false);
    setPendingUnseat(null);
  };

  // Auto-seat algorithm
  const autoSeat = () => {
    let seated = 0;
    let remaining = 0;
    const updated = [...tables.map(t => ({ ...t, seatNames: { ...(t.seatNames || {}) } }))];
    const stillUnseated = [...unseatedGuests];

    // Match by category to table labels (case-insensitive)
    for (const table of updated) {
      const sc = getTableSeatCount(table);
      const tableLabel = table.label.toLowerCase();

      for (let i = 0; i < sc; i++) {
        if (table.seatNames?.[i]) continue; // seat taken
        // Find matching guest
        const matchIdx = stillUnseated.findIndex(g =>
          tableLabel.includes(g.category.toLowerCase()) ||
          g.category.toLowerCase().includes(tableLabel.replace(/table\s*/i, "").trim())
        );
        if (matchIdx >= 0) {
          table.seatNames![i] = stillUnseated[matchIdx].name;
          stillUnseated.splice(matchIdx, 1);
          seated++;
        }
      }
    }

    // Fill remaining empty seats with leftover guests
    for (const table of updated) {
      const sc = getTableSeatCount(table);
      for (let i = 0; i < sc; i++) {
        if (table.seatNames?.[i]) continue;
        if (stillUnseated.length === 0) break;
        table.seatNames![i] = stillUnseated.shift()!.name;
        seated++;
      }
    }

    remaining = stillUnseated.length;
    setTables(updated);
    savePlan(updated);
    toast.success(`Seated ${seated} guests. ${remaining > 0 ? `${remaining} require manual placement.` : "All guests seated!"}`);
  };

  const clearAllSeats = () => {
    const updated = tables.map(t => ({ ...t, seatNames: {} }));
    setTables(updated);
    savePlan(updated);
    toast.success("All seat assignments cleared");
  };

  // Chair rendering helpers (read-only, simplified from builder)
  const renderChairSeat = (cx: number, cy: number, rotation: number, key: string, flags?: SeatFlag[], categoryColor?: string) => {
    const size = 10;
    const flagColor = flags?.length ? SEAT_FLAGS.find(f => f.key === flags[0])?.color : undefined;
    const effectiveColor = categoryColor || flagColor;
    return (
      <g key={key} transform={`translate(${cx}, ${cy}) rotate(${rotation})`}>
        <path
          d={CHAIR_PATH(size)}
          fill={effectiveColor ? effectiveColor + "40" : "hsl(var(--muted))"}
          stroke={effectiveColor || "hsl(var(--border))"}
          strokeWidth={effectiveColor ? 1.2 : 0.8}
        />
        {flags?.length && !categoryColor && (
          <text textAnchor="middle" dominantBaseline="central" fontSize={6} style={{ pointerEvents: "none", userSelect: "none" }}>
            {SEAT_FLAGS.find(f => f.key === flags[0])?.emoji}
          </text>
        )}
      </g>
    );
  };

  // Meal color map
  const mealColorMap = (() => {
    const meals = new Set<string>();
    eventGuests.forEach(g => { const m = g.custom_fields?.["Meal Choice"]; if (m) meals.add(m); });
    const map: Record<string, string> = {};
    let i = 0;
    meals.forEach(m => { map[m] = MEAL_PALETTE[i % MEAL_PALETTE.length]; i++; });
    if (!map["No Meal Selected"]) map["No Meal Selected"] = "#f97316";
    return map;
  })();

  const getCategoryColorForSeat = (table: TableItem, seatIdx: number) => {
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

  // Compute absolute seat positions for droppable overlays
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
        const guestName = table.seatNames?.[i];
        const guest = guestName ? eventGuests.find(g => g.name === guestName) : undefined;
        seatEls.push(
          <Tooltip key={`s${i}`}>
            <TooltipTrigger asChild>
              <g transform={`translate(${cx}, ${cy})`}>
                {renderChairSeat(0, 0, rotDeg, `seat-inner-${i}`, getFlags(i), getCatColor(i))}
                {guestName && (
                  <text textAnchor="middle" y={-14} fontSize={5} fill="hsl(var(--foreground))" fontWeight={500} style={{ pointerEvents: "none", userSelect: "none" }}>
                    {guestName.split(" ")[0]}
                  </text>
                )}
              </g>
            </TooltipTrigger>
            {guest && (
              <TooltipContent side="top" className="text-xs max-w-[200px]">
                <p className="font-semibold">{guest.name}</p>
                <p className="text-muted-foreground">{guest.category}</p>
                {guest.custom_fields?.["Meal Choice"] && <p>🍽️ {guest.custom_fields["Meal Choice"]}</p>}
                {guest.custom_fields?.["Dietary Restrictions"] && <p>⚠️ {guest.custom_fields["Dietary Restrictions"]}</p>}
                {guest.notes && <p>📝 {guest.notes}</p>}
              </TooltipContent>
            )}
          </Tooltip>
        );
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

      const renderSeatAt = (sx: number, sy: number, rot: number, idx: number) => {
        const guestName = table.seatNames?.[idx];
        const guest = guestName ? eventGuests.find(g => g.name === guestName) : undefined;
        return (
          <Tooltip key={`seat-${idx}`}>
            <TooltipTrigger asChild>
              <g transform={`translate(${sx}, ${sy})`}>
                {renderChairSeat(0, 0, rot, `seat-inner-${idx}`, getFlags(idx), getCatColor(idx))}
                {guestName && (
                  <text textAnchor="middle" y={rot === 0 ? 18 : -14} fontSize={5} fill="hsl(var(--foreground))" fontWeight={500} style={{ pointerEvents: "none", userSelect: "none" }}>
                    {guestName.split(" ")[0]}
                  </text>
                )}
              </g>
            </TooltipTrigger>
            {guest && (
              <TooltipContent side="top" className="text-xs max-w-[200px]">
                <p className="font-semibold">{guest.name}</p>
                <p className="text-muted-foreground">{guest.category}</p>
                {guest.custom_fields?.["Meal Choice"] && <p>🍽️ {guest.custom_fields["Meal Choice"]}</p>}
                {guest.custom_fields?.["Dietary Restrictions"] && <p>⚠️ {guest.custom_fields["Dietary Restrictions"]}</p>}
                {guest.notes && <p>📝 {guest.notes}</p>}
              </TooltipContent>
            )}
          </Tooltip>
        );
      };

      if (showTop) {
        for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
          seatEls.push(renderSeatAt(startX + i * gap, -(th / 2 + 10), 180, seatIdx));
        }
      }
      if (showBottom) {
        for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
          seatEls.push(renderSeatAt(startX + i * gap, th / 2 + 10, 0, seatIdx));
        }
      }
    }
    return seatEls;
  };

  const renderCeremonyChairs = (table: TableItem) => {
    const rows = table.chairRows || 5;
    const cols = table.chairCols || 8;
    const cs = 18;
    const gap = 4;
    const curvature = table.curvature || 0;
    const chairs: React.ReactNode[] = [];

    if (curvature <= 0) {
      const totalW = cols * cs + (cols - 1) * gap;
      const totalH = rows * cs + (rows - 1) * gap;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = -totalW / 2 + c * (cs + gap) + cs / 2;
          const cy = -totalH / 2 + r * (cs + gap) + cs / 2;
          chairs.push(
            <g key={`${r}-${c}`} transform={`translate(${cx}, ${cy})`}>
              <path d={CHAIR_PATH(cs * 0.75)} fill={table.color + "25"} stroke={table.color} strokeWidth={0.8} />
            </g>
          );
        }
      }
    } else {
      const baseRadius = 80 + (1 - curvature) * 200;
      const arcSpan = Math.PI * (0.3 + curvature * 0.5);
      for (let r = 0; r < rows; r++) {
        const rowRadius = baseRadius + r * (cs + gap);
        for (let c = 0; c < cols; c++) {
          const t = cols > 1 ? c / (cols - 1) : 0.5;
          const angle = -arcSpan / 2 + t * arcSpan + Math.PI / 2;
          const cx = Math.cos(angle) * rowRadius;
          const cy = Math.sin(angle) * rowRadius - baseRadius;
          const rotDeg = (angle * 180) / Math.PI - 90;
          chairs.push(
            <g key={`${r}-${c}`} transform={`translate(${cx}, ${cy}) rotate(${rotDeg})`}>
              <path d={CHAIR_PATH(cs * 0.75)} fill={table.color + "25"} stroke={table.color} strokeWidth={0.8} />
            </g>
          );
        }
      }
    }
    return <g>{chairs}</g>;
  };

  // Render table shape (read-only)
  const renderTableShape = (table: TableItem) => {
    if (GREENERY_KEYS.includes(table.category)) {
      const r = table.radius || 18;
      if (table.category === "bush-large") {
        const hw = (table.w || 72) / 2;
        const hh = (table.h || 18) / 2;
        return <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hh} fill={table.color + "30"} stroke="none" />;
      }
      if (table.category === "tree") {
        return (
          <g>
            <rect x={-3} y={r * 0.2} width={6} height={r * 0.6} rx={2} fill="#8B6914" stroke="#6B4F12" strokeWidth={1} />
            <circle cx={0} cy={-r * 0.15} r={r * 0.7} fill={table.color + "40"} stroke="none" />
          </g>
        );
      }
      return <circle cx={0} cy={0} r={r} fill={table.color + "35"} stroke="none" />;
    }
    if (table.shape === "ceremony-chairs") return renderCeremonyChairs(table);
    if (table.shape === "polygon") {
      const pts = table.points || [];
      if (pts.length < 3) return null;
      return <polygon points={pts.map(p => `${p.x},${p.y}`).join(" ")} fill={table.fillColor || table.color + "18"} stroke="none" strokeLinejoin="round" />;
    }
    if (table.category === "chair") {
      return <path d={CHAIR_PATH((table.w || 18) * 0.75)} fill={table.color + "25"} stroke="none" />;
    }
    if (table.shape === "triangle") {
      const r = table.radius || 24;
      return <polygon points={`0,${-r} ${r},${r} ${-r},${r}`} fill={table.color + "18"} stroke="none" strokeLinejoin="round" />;
    }
    if (table.shape === "round" || table.shape === "highboy") {
      return <circle r={table.radius || 30} fill={table.color + "18"} stroke="none" />;
    }
    return <rect x={-((table.w || 80) / 2)} y={-((table.h || 50) / 2)} width={table.w || 80} height={table.h || 50} rx={3} fill={table.color + "18"} stroke="none" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="flex h-[calc(100vh-180px)] min-h-[500px] border rounded-lg overflow-hidden bg-background">
        {/* Sidebar */}
        <div className={`${sidebarOpen ? "w-64" : "w-0"} transition-all duration-200 border-r border-border bg-muted/20 shrink-0 overflow-hidden flex flex-col`}>
          <div className="px-3 pt-3 pb-2 border-b border-border space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Unseated ({unseatedGuests.length})
              </h3>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={autoSeat} disabled={unseatedGuests.length === 0}>
                  <Wand2 className="w-3 h-3 mr-1" /> Auto-Seat
                </Button>
                {tables.some(t => Object.keys(t.seatNames || {}).length > 0) && (
                  <Button size="sm" variant="ghost" className="h-7 text-[10px] text-destructive hover:text-destructive" onClick={clearAllSeats}>
                    Unseat All
                  </Button>
                )}
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
              <Input
                className="h-7 text-xs pl-7"
                placeholder="Search guests..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-0.5">
              {(() => {
                // Group by category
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
                      {unseatedGuests.length === 0 ? "All guests seated! 🎉" : "No matching guests"}
                    </p>
                  );
                }
                return sortedKeys.map(cat => (
                  <div key={cat} className="mb-2">
                    <div className="flex items-center gap-1.5 px-1 py-1">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[cat] || "#6b7280" }}
                      />
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {cat} ({groups[cat].length})
                      </span>
                    </div>
                    {groups[cat].map(g => (
                      <DraggableGuest key={g.id} guest={g} />
                    ))}
                  </div>
                ));
              })()}
            </div>
          </ScrollArea>

          {/* Color Mode Selector + Legend */}
          <div className="px-3 py-2.5 border-t border-border space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Seat Colors</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {([
                { key: "category" as SeatColorMode, label: "Category" },
                { key: "vip" as SeatColorMode, label: "VIP" },
                { key: "rsvp" as SeatColorMode, label: "RSVP" },
                { key: "meal" as SeatColorMode, label: "Meal" },
              ]).map(opt => (
                <label key={opt.key} className="flex items-center gap-1 cursor-pointer">
                  <input type="radio" name="clientSeatColor" checked={seatColorMode === opt.key} onChange={() => setSeatColorMode(opt.key)} className="w-3 h-3 accent-accent" />
                  <span className="text-[10px] text-muted-foreground">{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="space-y-0.5">
              {seatColorMode === "category" && Object.entries(CATEGORY_COLORS).map(([k, c]) => (
                <div key={k} className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c }} />
                  <span className="text-[9px] text-muted-foreground">{k}</span>
                </div>
              ))}
              {seatColorMode === "vip" && Object.entries(VIP_COLORS).map(([k, c]) => (
                <div key={k} className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c }} />
                  <span className="text-[9px] text-muted-foreground">{k}</span>
                </div>
              ))}
              {seatColorMode === "rsvp" && Object.entries(RSVP_COLORS).map(([k, c]) => (
                <div key={k} className="flex items-center gap-1.5 capitalize">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c }} />
                  <span className="text-[9px] text-muted-foreground">{k}</span>
                </div>
              ))}
              {seatColorMode === "meal" && Object.entries(mealColorMap).map(([k, c]) => (
                <div key={k} className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c }} />
                  <span className="text-[9px] text-muted-foreground">{k}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Unseat drop zone */}
          <UnseatZone />
        </div>

        {/* Toggle sidebar */}
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="w-5 shrink-0 bg-muted/30 hover:bg-muted/60 flex items-center justify-center border-r border-border transition-colors"
        >
          {sidebarOpen ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        </button>

        {/* Canvas area */}
        <div className="flex-1 overflow-auto flex items-center justify-center p-4 bg-muted/10 relative">
          {/* Zoom controls */}
          <div className="absolute top-3 right-3 flex items-center gap-1 bg-background/90 border rounded-md px-1 py-0.5 z-10">
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setZoom(z => Math.max(0.25, z - 0.25))}>
              <ZoomOut className="w-3 h-3" />
            </Button>
            <span className="text-[10px] text-muted-foreground w-8 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setZoom(z => Math.min(3, z + 0.25))}>
              <ZoomIn className="w-3 h-3" />
            </Button>
            {saving && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground ml-1" />}
          </div>

          <div
            className="relative"
            style={{
              width: canvasWidth * zoom,
              height: canvasHeight * zoom,
              minWidth: canvasWidth * zoom,
              minHeight: canvasHeight * zoom,
            }}
          >
            <svg
              ref={canvasRef}
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
              className="w-full h-full border border-border rounded-lg bg-background shadow-sm"
            >
              {bgImageUrl && (
                <image href={bgImageUrl} x={0} y={0} width={canvasWidth} height={canvasHeight} preserveAspectRatio="xMidYMid slice" opacity={bgOpacity} />
              )}
              {tables.map(table => (
                <g key={table.id} transform={`translate(${table.x}, ${table.y}) rotate(${table.rotation})`}>
                  {renderTableShape(table)}
                  {renderSeats(table)}
                  <text textAnchor="middle" dominantBaseline="central" fontSize={10} fontWeight={500} fill="hsl(var(--foreground))" style={{ pointerEvents: "none", userSelect: "none" }}>
                    {table.label}
                  </text>
                </g>
              ))}
            </svg>
            {/* HTML droppable overlays for each seat */}
            {getSeatPositions().map(seat => {
              const size = 20 * zoom;
              return (
                <DroppableSeatOverlay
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
      </div>

      {/* Drag overlay */}
      <DragOverlay>
        {activeDragGuest && (
          <div className="px-3 py-2 rounded-md border border-primary bg-primary/10 shadow-lg text-xs font-medium">
            {activeDragGuest.name}
          </div>
        )}
      </DragOverlay>

      {/* Unseat confirmation */}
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
  );
};

/* ─── Unseat Drop Zone ─── */
const UnseatZone = () => {
  const { setNodeRef, isOver } = useDroppable({ id: "unseat-zone" });
  return (
    <div
      ref={setNodeRef}
      className={`mx-2 mb-2 p-3 rounded-lg border-2 border-dashed text-center transition-colors ${isOver ? "border-destructive bg-destructive/10" : "border-border/50 bg-muted/20"}`}
    >
      <p className="text-[10px] text-muted-foreground">Drop here to unseat</p>
    </div>
  );
};

export default ClientFloorPlanView;
