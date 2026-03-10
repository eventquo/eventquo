import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft, Save, Trash2, RotateCw, Loader2, Grid3X3,
  Circle, Square, RectangleHorizontal, Armchair, Music, UtensilsCrossed,
  Wine, Theater, Sofa, ZoomIn, ZoomOut, Eye, EyeOff, Camera, Lightbulb, Rows3,
  Triangle, Minus, TreePine, Flower2, Shrub, TreeDeciduous, Bath,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/* ─── Types ─── */
interface TableItem {
  id: string;
  label: string;
  x: number;
  y: number;
  shape: "round" | "rect" | "highboy" | "triangle" | "ceremony-chairs";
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
}

interface SeatingPlanBuilderProps {
  plan: { id: string; name: string; canvas_data: any; width: number; height: number };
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
      { key: "highboy-sq", label: "Square High-top", shape: "highboy" as const, radius: 15, seats: 0, icon: Square, isSquare: true },
      { key: "highboy-ci", label: "Circle High-top", shape: "highboy" as const, radius: 15, seats: 0, icon: Circle },
    ],
  },
  {
    label: "Seating",
    items: [
      { key: "chair", label: "Chair", shape: "rect" as const, w: 18, h: 18, seats: 0, icon: Armchair },
      { key: "ceremony-chairs", label: "Ceremony Chairs", shape: "rect" as const, w: 120, h: 18, seats: 0, icon: Rows3 },
      { key: "lounge", label: "Lounge Set", shape: "rect" as const, w: 72, h: 36, seats: 0, icon: Sofa },
      { key: "bench", label: "Bench", shape: "rect" as const, w: 60, h: 18, seats: 0, icon: RectangleHorizontal },
    ],
  },
  {
    label: "Structural",
    items: [
      { key: "stage", label: "Stage", shape: "rect" as const, w: 144, h: 96, seats: 0, icon: Theater },
      { key: "dancefloor", label: "Dance Floor", shape: "rect" as const, w: 144, h: 144, seats: 0, icon: Music },
      { key: "bar", label: "Bar", shape: "rect" as const, w: 96, h: 30, seats: 0, icon: Wine },
      { key: "dj-booth", label: "DJ Booth", shape: "rect" as const, w: 48, h: 30, seats: 0, icon: Music },
      { key: "buffet", label: "Buffet Line", shape: "rect" as const, w: 120, h: 30, seats: 0, icon: UtensilsCrossed },
      { key: "photo-booth", label: "Photo Booth", shape: "rect" as const, w: 60, h: 48, seats: 0, icon: Camera },
      { key: "lighting", label: "Lighting", shape: "round" as const, radius: 8, seats: 0, icon: Lightbulb },
      { key: "washroom", label: "Washrooms", shape: "rect" as const, w: 60, h: 48, seats: 0, icon: Bath },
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
];

const GRID_SCALES = [
  { label: "1 ft", value: 12 },
  { label: "5 ft", value: 60 },
  { label: "10 ft", value: 120 },
];

/* ─── Component ─── */
const SeatingPlanBuilder = ({ plan, onClose, onSave }: SeatingPlanBuilderProps) => {
  const [tables, setTables] = useState<TableItem[]>(plan.canvas_data?.tables || []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [planName, setPlanName] = useState(plan.name);
  const [gridSize, setGridSize] = useState(60); // default 5ft
  const [showGrid, setShowGrid] = useState(true);
  const [showClearance, setShowClearance] = useState(false);
  const [zoom, setZoom] = useState(1);
  const canvasRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const justSelectedRef = useRef(false);

  const selected = tables.find((t) => t.id === selectedId);

  /* ─── Actions ─── */
  const snapToGrid = (v: number) => Math.round(v / gridSize) * gridSize;

  const GREENERY_KEYS = ["bush-round", "bush-large", "bush-small", "tree"];
  const GREENERY_COLOR = "#22c55e";

  const addAsset = (asset: any) => {
    // Ceremony chairs: generate a row of individual chair rects
    if (asset.key === "ceremony-chairs") {
      const newItem: TableItem = {
        id: crypto.randomUUID(),
        label: "Ceremony Chairs",
        x: plan.width / 2,
        y: plan.height / 2,
        shape: "ceremony-chairs",
        seats: 0,
        rotation: 0,
        color: TABLE_COLORS[tables.length % TABLE_COLORS.length],
        category: "ceremony-chairs",
        chairRows: 5,
        chairCols: 8,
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
      x: plan.width / 2,
      y: plan.height / 2,
      shape: isSquareHighboy ? "rect" : asset.shape,
      radius: (!isSquareHighboy && (asset.shape === "round" || asset.shape === "highboy" || asset.shape === "triangle")) ? asset.radius : undefined,
      w: (asset.shape === "rect" || isSquareHighboy) ? (isSquareHighboy ? 24 : asset.w) : undefined,
      h: (asset.shape === "rect" || isSquareHighboy) ? (isSquareHighboy ? 24 : asset.h) : undefined,
      seats: asset.seats,
      rotation: 0,
      color: isGreenery ? GREENERY_COLOR : TABLE_COLORS[tables.length % TABLE_COLORS.length],
      category: asset.key,
    };
    setTables((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
  };

  const updateTable = (id: string, updates: Partial<TableItem>) => {
    setTables((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
  };

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    setTables((prev) => prev.filter((t) => t.id !== selectedId));
    setSelectedId(null);
  }, [selectedId]);

  // Keyboard delete
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        // Don't delete if user is typing in an input
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        deleteSelected();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [deleteSelected]);

  const handleSave = async () => {
    setSaving(true);
    await onSave({ tables, _name: planName });
    setSaving(false);
  };

  /* ─── SVG Drag ─── */
  const getSVGPoint = useCallback(
    (e: React.MouseEvent) => {
      const svg = canvasRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const scaleX = plan.width / rect.width;
      const scaleY = plan.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    },
    [plan.width, plan.height]
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent, table: TableItem) => {
      e.stopPropagation();
      e.preventDefault();
      const pt = getSVGPoint(e as any);
      dragRef.current = { id: table.id, offsetX: pt.x - table.x, offsetY: pt.y - table.y };
      setSelectedId(table.id);
      justSelectedRef.current = true;
    },
    [getSVGPoint]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragRef.current) return;
      const pt = getSVGPoint(e as any);
      const rawX = pt.x - dragRef.current.offsetX;
      const rawY = pt.y - dragRef.current.offsetY;
      const x = Math.max(0, Math.min(plan.width, snapToGrid(rawX)));
      const y = Math.max(0, Math.min(plan.height, snapToGrid(rawY)));
      updateTable(dragRef.current.id, { x, y });
    },
    [getSVGPoint, plan.width, plan.height, gridSize]
  );

  const onPointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  /* ─── Seat Rendering ─── */
  const renderSeats = (table: TableItem) => {
    if (table.seats <= 0) return null;
    const seatEls: React.ReactNode[] = [];
    const seatR = 5;

    if (table.shape === "round" || table.shape === "highboy" || table.shape === "triangle") {
      // Circular layout for round tables
      const dist = (table.radius || 35) + 12;
      for (let i = 0; i < table.seats; i++) {
        const angle = (2 * Math.PI * i) / table.seats - Math.PI / 2;
        seatEls.push(
          <circle key={i} cx={Math.cos(angle) * dist} cy={Math.sin(angle) * dist} r={seatR}
            fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth={1} />
        );
      }
    } else {
      // Rectangular: seats along the two long sides only
      const tw = table.w || 80;
      const th = table.h || 50;
      const seatSpacing = 14;
      const perSide = Math.ceil(table.seats / 2);
      const usableW = tw - 12; // padding from edges
      const gap = Math.min(seatSpacing, usableW / Math.max(perSide, 1));
      const startX = -((perSide - 1) * gap) / 2;

      let seatIdx = 0;
      // Top side
      for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
        seatEls.push(
          <circle key={`t${i}`} cx={startX + i * gap} cy={-(th / 2 + 10)} r={seatR}
            fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth={1} />
        );
      }
      // Bottom side
      for (let i = 0; i < perSide && seatIdx < table.seats; i++, seatIdx++) {
        seatEls.push(
          <circle key={`b${i}`} cx={startX + i * gap} cy={th / 2 + 10} r={seatR}
            fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth={1} />
        );
      }
      // Head seats (ends)
      if (table.headLeft) {
        seatEls.push(
          <circle key="hl" cx={-(tw / 2 + 10)} cy={0} r={seatR}
            fill="hsl(var(--accent))" stroke="hsl(var(--border))" strokeWidth={1} />
        );
      }
      if (table.headRight) {
        seatEls.push(
          <circle key="hr" cx={tw / 2 + 10} cy={0} r={seatR}
            fill="hsl(var(--accent))" stroke="hsl(var(--border))" strokeWidth={1} />
        );
      }
    }
    return seatEls;
  };

  /* ─── Clearance Ring ─── */
  const renderClearance = (table: TableItem) => {
    if (!showClearance) return null;
    const buffer = 36; // 3ft = 36 inches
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
    const w = (table.w || 80) + buffer * 2;
    const h = (table.h || 50) + buffer * 2;
    return (
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={6}
        fill="none"
        stroke="hsl(var(--destructive) / 0.25)"
        strokeWidth={1}
        strokeDasharray="6 4"
      />
    );
  };

  /* ─── Render ─── */
  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* ── Top toolbar ── */}
      <div className="h-14 border-b border-border flex items-center justify-between px-4 shrink-0 bg-background">
        <div className="flex items-center gap-3">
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
          {/* Grid controls */}
          <div className="flex items-center gap-1 mr-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant={showGrid ? "secondary" : "ghost"}
                  className="h-8 w-8"
                  onClick={() => setShowGrid(!showGrid)}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Toggle Grid</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant={showClearance ? "secondary" : "ghost"}
                  className="h-8 w-8"
                  onClick={() => setShowClearance(!showClearance)}
                >
                  {showClearance ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Safety Clearance (3ft)</TooltipContent>
            </Tooltip>
          </div>

          <Separator orientation="vertical" className="h-6" />

          {/* Grid scale */}
          <div className="flex items-center gap-1 mx-2">
            {GRID_SCALES.map((s) => (
              <Button
                key={s.value}
                size="sm"
                variant={gridSize === s.value ? "secondary" : "ghost"}
                className="h-7 text-xs px-2"
                onClick={() => setGridSize(s.value)}
              >
                {s.label}
              </Button>
            ))}
          </div>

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

          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Save className="w-3.5 h-3.5 mr-1" />}
            Save
          </Button>
        </div>
      </div>

      {/* ── Main Area ── */}
      <div className="flex flex-1 min-h-0">
        {/* ── Left Sidebar: Asset Library ── */}
        <div className="w-56 border-r border-border bg-muted/20 shrink-0 flex flex-col">
          <div className="px-3 pt-3 pb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Asset Library</p>
          </div>
          <ScrollArea className="flex-1">
            <div className="px-3 pb-4 space-y-4">
              {ASSET_CATEGORIES.map((cat) => (
                <div key={cat.label}>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 mb-2">
                    {cat.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {cat.items.map((item) => (
                      <button
                        key={item.key}
                        className="flex flex-col items-center gap-1 p-2 rounded-md border border-border/50 bg-background hover:border-accent hover:bg-accent/5 transition-all text-center cursor-grab active:cursor-grabbing"
                        onClick={() => addAsset(item)}
                      >
                        <item.icon className="w-4 h-4 text-muted-foreground" />
                        <span className="text-[10px] text-muted-foreground leading-tight">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* ── Canvas ── */}
        <div className="flex-1 overflow-auto bg-muted/10 flex items-center justify-center p-6">
          <div
            style={{
              width: plan.width * zoom,
              height: plan.height * zoom,
              minWidth: plan.width * zoom,
              minHeight: plan.height * zoom,
            }}
            className="border border-border rounded-lg shadow-sm bg-background relative"
          >
            <svg
              ref={canvasRef}
              viewBox={`0 0 ${plan.width} ${plan.height}`}
              className="w-full h-full cursor-crosshair"
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onClick={() => {
                if (justSelectedRef.current) {
                  justSelectedRef.current = false;
                  return;
                }
                setSelectedId(null);
              }}
            >
              {/* Grid */}
              {showGrid && (
                <>
                  <defs>
                    <pattern id="grid" width={gridSize} height={gridSize} patternUnits="userSpaceOnUse">
                      <path
                        d={`M ${gridSize} 0 L 0 0 0 ${gridSize}`}
                        fill="none"
                        stroke="hsl(var(--border))"
                        strokeWidth="0.5"
                        opacity="0.4"
                      />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid)" />
                </>
              )}

              {/* Objects */}
              {tables.map((table) => {
                const isSelected = table.id === selectedId;
                return (
                  <g
                    key={table.id}
                    transform={`translate(${table.x}, ${table.y}) rotate(${table.rotation})`}
                  onPointerDown={(e) => onPointerDown(e, table)}
                    onClick={(e) => e.stopPropagation()}
                    style={{ cursor: "grab" }}
                  >
                    {renderClearance(table)}
                    {renderSeats(table)}
                    {/* Bush / greenery - organic shape */}
                    {["bush-round", "bush-large", "bush-small", "tree"].includes(table.category) ? (() => {
                      const r = table.radius || 18;
                      const stroke = isSelected ? "hsl(var(--primary))" : table.color;
                      const sw = isSelected ? 2.5 : 1.5;
                      if (table.category === "bush-large") {
                        // Hedge: rounded rect with bumpy top
                        const hw = (table.w || 72) / 2;
                        const hh = (table.h || 18) / 2;
                        return (
                          <g>
                            <rect x={-hw} y={-hh} width={hw * 2} height={hh * 2} rx={hh} fill={table.color + "30"} stroke="none" />
                            {/* Bumps along top */}
                            {Array.from({ length: Math.max(3, Math.floor(hw / 12)) }).map((_, i, arr) => {
                              const cx = -hw + (hw * 2) / (arr.length + 1) * (i + 1);
                              return <circle key={i} cx={cx} cy={-hh + 2} r={hh * 0.7} fill={table.color + "25"} stroke="none" />;
                            })}
                          </g>
                        );
                      }
                      if (table.category === "tree") {
                        // Tree: trunk + canopy cluster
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
                      // Round bush / small shrub: cluster of overlapping circles
                      return (
                        <g>
                          <circle cx={0} cy={0} r={r} fill={table.color + "35"} stroke="none" />
                          <circle cx={-r * 0.45} cy={-r * 0.3} r={r * 0.55} fill={table.color + "25"} stroke="none" />
                          <circle cx={r * 0.45} cy={-r * 0.25} r={r * 0.5} fill={table.color + "25"} stroke="none" />
                          <circle cx={r * 0.3} cy={r * 0.4} r={r * 0.45} fill={table.color + "20"} stroke="none" />
                          <circle cx={-r * 0.3} cy={r * 0.35} r={r * 0.5} fill={table.color + "20"} stroke="none" />
                        </g>
                      );
                    })() : table.shape === "ceremony-chairs" ? (() => {
                      const rows = table.chairRows || 5;
                      const cols = table.chairCols || 8;
                      const cs = 18; // chair size
                      const gap = 4;
                      const totalW = cols * cs + (cols - 1) * gap;
                      const totalH = rows * cs + (rows - 1) * gap;
                      const chairs: React.ReactNode[] = [];
                      for (let r = 0; r < rows; r++) {
                        for (let c = 0; c < cols; c++) {
                          chairs.push(
                            <rect
                              key={`${r}-${c}`}
                              x={-totalW / 2 + c * (cs + gap)}
                              y={-totalH / 2 + r * (cs + gap)}
                              width={cs}
                              height={cs}
                              rx={2}
                              fill={table.color + "25"}
                              stroke={isSelected ? "hsl(var(--primary))" : table.color}
                              strokeWidth={isSelected ? 1.5 : 0.8}
                            />
                          );
                        }
                      }
                      return <g>{chairs}</g>;
                    })() : table.shape === "triangle" ? (
                      <polygon
                        points={(() => {
                          const r = table.radius || 24;
                          return `0,${-r} ${r},${r} ${-r},${r}`;
                        })()}
                        fill={table.color + "18"}
                        stroke={isSelected ? "hsl(var(--primary))" : table.color}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                        strokeLinejoin="round"
                      />
                    ) : table.shape === "round" || table.shape === "highboy" ? (
                      <circle
                        r={table.radius || 30}
                        fill={table.color + "18"}
                        stroke={isSelected ? "hsl(var(--primary))" : table.color}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                    ) : (
                      <rect
                        x={-((table.w || 80) / 2)}
                        y={-((table.h || 50) / 2)}
                        width={table.w || 80}
                        height={table.h || 50}
                        rx={3}
                        fill={table.color + "18"}
                        stroke={isSelected ? "hsl(var(--primary))" : table.color}
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                    )}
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
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* ── Right Sidebar: Inspector ── */}
        <div className="w-60 border-l border-border bg-muted/20 shrink-0 flex flex-col">
          <div className="px-4 pt-3 pb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Inspector</p>
          </div>
          <ScrollArea className="flex-1">
            <div className="px-4 pb-4">
              {selected ? (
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
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Rows</label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          min={1}
                          max={50}
                          value={selected.chairRows || 5}
                          onChange={(e) => updateTable(selected.id, { chairRows: parseInt(e.target.value) || 1 })}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Chairs / Row</label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          min={1}
                          max={50}
                          value={selected.chairCols || 8}
                          onChange={(e) => updateTable(selected.id, { chairCols: parseInt(e.target.value) || 1 })}
                        />
                      </div>
                    </div>
                  )}

                  {selected.seats > 0 && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Seats (per long side)</label>
                      <Input
                        className="h-8 text-sm"
                        type="number"
                        min={1}
                        max={20}
                        value={selected.seats}
                        onChange={(e) => updateTable(selected.id, { seats: parseInt(e.target.value) || 1 })}
                      />
                    </div>
                  )}

                  {selected.shape === "rect" && selected.seats > 0 && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1.5 block">Head Seats (ends)</label>
                      <div className="flex gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!selected.headLeft}
                            onChange={(e) => updateTable(selected.id, { headLeft: e.target.checked })}
                            className="rounded border-border"
                          />
                          Left
                        </label>
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!selected.headRight}
                            onChange={(e) => updateTable(selected.id, { headRight: e.target.checked })}
                            className="rounded border-border"
                          />
                          Right
                        </label>
                      </div>
                    </div>
                  )}

                  {(selected.shape === "round" || selected.shape === "highboy" || selected.shape === "triangle") && (
                    <div>
                      <label className="text-[11px] text-muted-foreground mb-1 block">Radius</label>
                      <Input
                        className="h-8 text-sm"
                        type="number"
                        min={10}
                        max={200}
                        value={selected.radius || 30}
                        onChange={(e) => updateTable(selected.id, { radius: parseInt(e.target.value) || 30 })}
                      />
                    </div>
                  )}

                  {selected.shape === "rect" && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Width</label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          min={10}
                          value={selected.w || 80}
                          onChange={(e) => updateTable(selected.id, { w: parseInt(e.target.value) || 80 })}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-muted-foreground mb-1 block">Height</label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          min={10}
                          value={selected.h || 50}
                          onChange={(e) => updateTable(selected.id, { h: parseInt(e.target.value) || 50 })}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Rotation</label>
                    <div className="flex gap-2">
                      <Input
                        className="h-8 text-sm flex-1"
                        type="number"
                        step={15}
                        value={selected.rotation}
                        onChange={(e) => updateTable(selected.id, { rotation: parseInt(e.target.value) || 0 })}
                      />
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-8 w-8"
                        onClick={() => updateTable(selected.id, { rotation: (selected.rotation + 45) % 360 })}
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Position</label>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[9px] text-muted-foreground/60 mb-0.5 block">X</label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          value={Math.round(selected.x)}
                          onChange={(e) => updateTable(selected.id, { x: parseInt(e.target.value) || 0 })}
                        />
                      </div>
                      <div>
                        <label className="text-[9px] text-muted-foreground/60 mb-0.5 block">Y</label>
                        <Input
                          className="h-8 text-sm"
                          type="number"
                          value={Math.round(selected.y)}
                          onChange={(e) => updateTable(selected.id, { y: parseInt(e.target.value) || 0 })}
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
                          className={`w-6 h-6 rounded-full border-2 transition-all ${
                            selected.color === c ? "border-foreground scale-110" : "border-transparent"
                          }`}
                          style={{ backgroundColor: c }}
                          onClick={() => updateTable(selected.id, { color: c })}
                        />
                      ))}
                    </div>
                  </div>

                  <Separator />

                  <Button size="sm" variant="destructive" className="w-full" onClick={deleteSelected}>
                    <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                  </Button>
                </div>
              ) : (
                <div className="text-center py-8">
                  <p className="text-xs text-muted-foreground">
                    Select an element on the canvas to edit its properties.
                  </p>
                </div>
              )}
            </div>
          </ScrollArea>

          {/* Stats footer */}
          <div className="border-t border-border px-4 py-2.5">
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>{tables.filter((t) => t.seats > 0).length} tables</span>
              <span>{tables.filter((t) => t.seats <= 0).length} objects</span>
              <span>{tables.reduce((a, t) => a + t.seats + (t.headLeft ? 1 : 0) + (t.headRight ? 1 : 0) + (t.shape === "ceremony-chairs" ? (t.chairRows || 5) * (t.chairCols || 8) : 0), 0)} seats</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SeatingPlanBuilder;
