import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Plus, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StaffMember } from "./StaffMemberDialog";
import type { StaffShift } from "./StaffShiftDialog";

interface Props {
  members: StaffMember[];
  shifts: StaffShift[];
  trips: { id: string; name: string }[];
  onEditShift: (shift: StaffShift) => void;
  onNewShift: (init: Partial<StaffShift>) => void;
  onRefresh: () => void;
}

const startOfWeek = (d: Date) => {
  const nd = new Date(d);
  const day = nd.getDay(); // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  nd.setDate(nd.getDate() + diff);
  nd.setHours(0, 0, 0, 0);
  return nd;
};

const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

const StaffScheduleCalendar = ({ members, shifts, trips, onEditShift, onNewShift, onRefresh }: Props) => {
  const [anchor, setAnchor] = useState(() => startOfWeek(new Date()));
  const [filterMemberId, setFilterMemberId] = useState<string | null>(null);
  const [dragMemberId, setDragMemberId] = useState<string | null>(null);
  const [dragShiftId, setDragShiftId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(anchor);
      d.setDate(anchor.getDate() + i);
      return d;
    });
  }, [anchor]);

  const memberById = useMemo(() => {
    const m = new Map<string, StaffMember>();
    members.forEach(x => m.set(x.id, x));
    return m;
  }, [members]);

  const tripName = (id: string | null) => trips.find(t => t.id === id)?.name;

  const shiftsByDay = useMemo(() => {
    const map: Record<string, StaffShift[]> = {};
    for (const s of shifts) {
      if (filterMemberId && s.staff_member_id !== filterMemberId) continue;
      (map[s.shift_date] ||= []).push(s);
    }
    Object.values(map).forEach(list =>
      list.sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""))
    );
    return map;
  }, [shifts, filterMemberId]);

  const handleDropOnDay = async (dateKey: string) => {
    if (dragMemberId) {
      onNewShift({ staff_member_id: dragMemberId, shift_date: dateKey });
      setDragMemberId(null);
    } else if (dragShiftId) {
      const sb: any = supabase;
      await sb.from("staff_shifts").update({ shift_date: dateKey }).eq("id", dragShiftId);
      setDragShiftId(null);
      toast.success("Shift moved");
      onRefresh();
    }
    setDragOverDay(null);
  };

  const weekLabel = `${days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${days[6].toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  const todayKey = fmtDate(new Date());

  return (
    <div className="grid lg:grid-cols-[220px_1fr] gap-4">
      {/* Left rail: staff chips */}
      <div className="bg-card border border-border rounded-lg p-3 h-fit">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Staff</p>
        {members.length === 0 ? (
          <p className="text-xs text-muted-foreground">Add staff members first.</p>
        ) : (
          <div className="space-y-1">
            <button
              onClick={() => setFilterMemberId(null)}
              className={`w-full text-left text-xs px-2 py-1.5 rounded transition ${!filterMemberId ? "bg-muted font-medium" : "hover:bg-muted/50"}`}
            >
              All staff ({members.length})
            </button>
            {members.map(m => (
              <div
                key={m.id}
                draggable
                onDragStart={() => setDragMemberId(m.id)}
                onDragEnd={() => setDragMemberId(null)}
                onClick={() => setFilterMemberId(filterMemberId === m.id ? null : m.id)}
                className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-grab active:cursor-grabbing transition group ${filterMemberId === m.id ? "bg-muted" : "hover:bg-muted/50"}`}
                title="Drag onto a day to schedule"
              >
                <GripVertical className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100" />
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                <span className="text-xs font-medium truncate flex-1">{m.name}</span>
              </div>
            ))}
          </div>
        )}
        <p className="text-[10px] text-muted-foreground mt-3 leading-relaxed">
          Drag a staff chip onto a day to schedule. Drag an existing shift to move it.
        </p>
      </div>

      {/* Calendar */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" onClick={() => { const n = new Date(anchor); n.setDate(n.getDate() - 7); setAnchor(n); }}>
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => setAnchor(startOfWeek(new Date()))}>Today</Button>
            <Button size="sm" variant="outline" onClick={() => { const n = new Date(anchor); n.setDate(n.getDate() + 7); setAnchor(n); }}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-sm font-medium text-foreground">{weekLabel}</p>
        </div>

        <div className="grid grid-cols-7 gap-2">
          {days.map(d => {
            const key = fmtDate(d);
            const dayShifts = shiftsByDay[key] || [];
            const isToday = key === todayKey;
            const isOver = dragOverDay === key;
            return (
              <div
                key={key}
                onDragOver={(e) => { e.preventDefault(); setDragOverDay(key); }}
                onDragLeave={() => setDragOverDay(prev => prev === key ? null : prev)}
                onDrop={() => handleDropOnDay(key)}
                className={`bg-card border rounded-lg min-h-[200px] p-2 flex flex-col transition ${isOver ? "border-primary bg-primary/5" : "border-border"}`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <p className="text-[10px] uppercase text-muted-foreground font-semibold">
                      {d.toLocaleDateString("en-US", { weekday: "short" })}
                    </p>
                    <p className={`text-base font-bold ${isToday ? "text-primary" : "text-foreground"}`}>
                      {d.getDate()}
                    </p>
                  </div>
                  <button
                    onClick={() => onNewShift({ shift_date: key })}
                    className="opacity-0 hover:opacity-100 group-hover:opacity-100 text-muted-foreground hover:text-foreground"
                    title="Add shift"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 space-y-1 overflow-y-auto">
                  {dayShifts.length === 0 && (
                    <button
                      onClick={() => onNewShift({ shift_date: key })}
                      className="w-full text-[10px] text-muted-foreground/60 border border-dashed border-border rounded py-2 hover:border-primary/50 hover:text-muted-foreground transition"
                    >
                      + Add
                    </button>
                  )}
                  {dayShifts.map(s => {
                    const m = memberById.get(s.staff_member_id);
                    const color = s.color || m?.color || "#6366f1";
                    const tName = tripName(s.trip_id);
                    return (
                      <div
                        key={s.id}
                        draggable
                        onDragStart={(e) => { e.stopPropagation(); setDragShiftId(s.id); }}
                        onDragEnd={() => setDragShiftId(null)}
                        onClick={() => onEditShift(s)}
                        className="rounded p-1.5 cursor-pointer hover:brightness-95 transition text-white text-[11px] leading-tight"
                        style={{ backgroundColor: color }}
                      >
                        <p className="font-semibold truncate">{m?.name || "Unknown"}</p>
                        {(s.start_time || s.end_time) && (
                          <p className="opacity-90 text-[10px]">
                            {s.start_time?.slice(0, 5)}{s.end_time && `–${s.end_time.slice(0, 5)}`}
                          </p>
                        )}
                        {s.title && <p className="opacity-90 text-[10px] truncate">{s.title}</p>}
                        {tName && <p className="opacity-80 text-[10px] truncate italic">{tName}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default StaffScheduleCalendar;
