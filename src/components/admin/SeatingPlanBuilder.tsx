import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Save, Plus, Trash2, Circle, Square, RotateCw, Loader2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface TableItem {
  id: string;
  label: string;
  x: number;
  y: number;
  shape: "round" | "rect";
  radius?: number;
  w?: number;
  h?: number;
  seats: number;
  rotation: number;
  color: string;
}

interface SeatingPlanBuilderProps {
  plan: { id: string; name: string; canvas_data: any; width: number; height: number };
  onClose: () => void;
  onSave: (canvasData: any) => Promise<void>;
}

const TABLE_COLORS = [
  "hsl(var(--accent))",
  "#6366f1",
  "#f59e0b",
  "#10b981",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
];

const SeatingPlanBuilder = ({ plan, onClose, onSave }: SeatingPlanBuilderProps) => {
  const [tables, setTables] = useState<TableItem[]>(plan.canvas_data?.tables || []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [planName, setPlanName] = useState(plan.name);
  const canvasRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const selected = tables.find(t => t.id === selectedId);

  const addTable = (shape: "round" | "rect") => {
    const newTable: TableItem = {
      id: crypto.randomUUID(),
      label: `Table ${tables.length + 1}`,
      x: plan.width / 2,
      y: plan.height / 2,
      shape,
      radius: shape === "round" ? 35 : undefined,
      w: shape === "rect" ? 80 : undefined,
      h: shape === "rect" ? 50 : undefined,
      seats: shape === "round" ? 8 : 6,
      rotation: 0,
      color: TABLE_COLORS[tables.length % TABLE_COLORS.length],
    };
    setTables(prev => [...prev, newTable]);
    setSelectedId(newTable.id);
  };

  const updateTable = (id: string, updates: Partial<TableItem>) => {
    setTables(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setTables(prev => prev.filter(t => t.id !== selectedId));
    setSelectedId(null);
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave({ tables });
    setSaving(false);
  };

  // SVG drag handling
  const getSVGPoint = useCallback((e: React.MouseEvent) => {
    const svg = canvasRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = plan.width / rect.width;
    const scaleY = plan.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }, [plan.width, plan.height]);

  const onPointerDown = useCallback((e: React.PointerEvent, table: TableItem) => {
    e.stopPropagation();
    const pt = getSVGPoint(e as any);
    dragRef.current = { id: table.id, offsetX: pt.x - table.x, offsetY: pt.y - table.y };
    setSelectedId(table.id);
    (e.target as Element).setPointerCapture(e.pointerId);
  }, [getSVGPoint]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const pt = getSVGPoint(e as any);
    const x = Math.max(0, Math.min(plan.width, pt.x - dragRef.current.offsetX));
    const y = Math.max(0, Math.min(plan.height, pt.y - dragRef.current.offsetY));
    updateTable(dragRef.current.id, { x, y });
  }, [getSVGPoint, plan.width, plan.height]);

  const onPointerUp = useCallback(() => { dragRef.current = null; }, []);

  const renderSeats = (table: TableItem) => {
    const seats = [];
    const count = table.seats;
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count - Math.PI / 2;
      const dist = table.shape === "round" ? (table.radius || 35) + 14 : Math.max(table.w || 80, table.h || 50) / 2 + 14;
      const sx = Math.cos(angle) * dist;
      const sy = Math.sin(angle) * dist;
      seats.push(
        <circle key={i} cx={sx} cy={sy} r={6} fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth={1.5} />
      );
    }
    return seats;
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={onClose}>
            <ArrowLeft className="w-4 h-4 mr-1" /> Back
          </Button>
          <Input
            className="h-8 w-48 text-sm font-medium"
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => addTable("round")}>
            <Circle className="w-3.5 h-3.5 mr-1" /> Round Table
          </Button>
          <Button size="sm" variant="outline" onClick={() => addTable("rect")}>
            <Square className="w-3.5 h-3.5 mr-1" /> Rect Table
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : <Save className="w-3.5 h-3.5 mr-1" />}
            Save
          </Button>
        </div>
      </div>

      <div className="flex gap-4">
        {/* Canvas */}
        <div className="flex-1 border rounded-lg bg-muted/10 overflow-hidden" style={{ aspectRatio: `${plan.width}/${plan.height}` }}>
          <svg
            ref={canvasRef}
            viewBox={`0 0 ${plan.width} ${plan.height}`}
            className="w-full h-full cursor-crosshair"
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onClick={() => setSelectedId(null)}
          >
            {/* Grid */}
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="hsl(var(--border))" strokeWidth="0.5" opacity="0.5" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />

            {tables.map((table) => {
              const isSelected = table.id === selectedId;
              return (
                <g
                  key={table.id}
                  transform={`translate(${table.x}, ${table.y}) rotate(${table.rotation})`}
                  onPointerDown={(e) => onPointerDown(e, table)}
                  style={{ cursor: "grab" }}
                >
                  {renderSeats(table)}
                  {table.shape === "round" ? (
                    <circle
                      r={table.radius || 35}
                      fill={table.color + "22"}
                      stroke={isSelected ? "hsl(var(--primary))" : table.color}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                  ) : (
                    <rect
                      x={-((table.w || 80) / 2)}
                      y={-((table.h || 50) / 2)}
                      width={table.w || 80}
                      height={table.h || 50}
                      rx={4}
                      fill={table.color + "22"}
                      stroke={isSelected ? "hsl(var(--primary))" : table.color}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                  )}
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={11}
                    fontWeight={600}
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

        {/* Properties Panel */}
        <div className="w-56 shrink-0 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Properties</p>
          {selected ? (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Label</label>
                <Input className="h-8 text-sm" value={selected.label} onChange={(e) => updateTable(selected.id, { label: e.target.value })} />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Seats</label>
                <Input className="h-8 text-sm" type="number" min={1} max={20} value={selected.seats} onChange={(e) => updateTable(selected.id, { seats: parseInt(e.target.value) || 1 })} />
              </div>
              {selected.shape === "round" && (
                <div>
                  <label className="text-[11px] text-muted-foreground mb-1 block">Radius</label>
                  <Input className="h-8 text-sm" type="number" min={20} max={100} value={selected.radius || 35} onChange={(e) => updateTable(selected.id, { radius: parseInt(e.target.value) || 35 })} />
                </div>
              )}
              {selected.shape === "rect" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Width</label>
                    <Input className="h-8 text-sm" type="number" min={30} value={selected.w || 80} onChange={(e) => updateTable(selected.id, { w: parseInt(e.target.value) || 80 })} />
                  </div>
                  <div>
                    <label className="text-[11px] text-muted-foreground mb-1 block">Height</label>
                    <Input className="h-8 text-sm" type="number" min={30} value={selected.h || 50} onChange={(e) => updateTable(selected.id, { h: parseInt(e.target.value) || 50 })} />
                  </div>
                </div>
              )}
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Rotation</label>
                <div className="flex gap-2">
                  <Input className="h-8 text-sm flex-1" type="number" step={15} value={selected.rotation} onChange={(e) => updateTable(selected.id, { rotation: parseInt(e.target.value) || 0 })} />
                  <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => updateTable(selected.id, { rotation: (selected.rotation + 45) % 360 })}>
                    <RotateCw className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground mb-1 block">Color</label>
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
              <Button size="sm" variant="destructive" className="w-full mt-2" onClick={deleteSelected}>
                <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete Table
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Select a table to edit its properties, or add a new table using the buttons above.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default SeatingPlanBuilder;
