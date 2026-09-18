import { useMemo, useState } from "react";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfDay,
  addDays,
  addMonths,
  subMonths,
  format,
  isSameMonth,
  isSameDay,
  parseISO,
} from "date-fns";
import { ChevronLeft, ChevronRight, CalendarSync } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface Appointment {
  id: string;
  guest_name: string;
  start_time: string;
  end_time: string;
  status: string;
  booking_page_id: string;
}

interface BookingPage {
  id: string;
  title: string;
  color: string;
}

interface ExternalEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  all_day: boolean;
  provider: string;
  calendar_email: string | null;
}

type CalEntry =
  | { kind: "appt"; id: string; date: Date; title: string; color: string; time: string; raw: Appointment; isStart: boolean; isEnd: boolean; isMulti: boolean }
  | { kind: "ext"; id: string; date: Date; title: string; color: string; time: string; raw: ExternalEvent; isStart: boolean; isEnd: boolean; isMulti: boolean };

interface Props {
  appointments: Appointment[];
  pages: BookingPage[];
  externalEvents: ExternalEvent[];
}

export default function AppointmentsCalendarView({ appointments, pages, externalEvents }: Props) {
  const [cursor, setCursor] = useState(new Date());

  const pageMap = useMemo(() => {
    const m = new Map<string, BookingPage>();
    pages.forEach((p) => m.set(p.id, p));
    return m;
  }, [pages]);

  const expandDays = (start: Date, end: Date, allDay: boolean): Date[] => {
    const s = startOfDay(start);
    // For all-day events the end is typically exclusive; back off by 1ms
    const effectiveEnd = allDay ? new Date(end.getTime() - 1) : end;
    let e = startOfDay(effectiveEnd);
    if (e < s) e = s;
    const out: Date[] = [];
    for (let d = s; d <= e; d = addDays(d, 1)) out.push(d);
    return out;
  };

  const entries = useMemo<CalEntry[]>(() => {
    const list: CalEntry[] = [];
    appointments.forEach((a) => {
      if (a.status === "cancelled") return;
      try {
        const start = parseISO(a.start_time);
        const end = a.end_time ? parseISO(a.end_time) : start;
        const page = pageMap.get(a.booking_page_id);
        const days = expandDays(start, end, false);
        const isMulti = days.length > 1;
        days.forEach((d, i) => {
          list.push({
            kind: "appt",
            id: a.id,
            date: d,
            title: a.guest_name || page?.title || "Appointment",
            color: page?.color || "#7c3aed",
            time: i === 0 ? format(start, "h:mm a") : "→",
            raw: a,
            isStart: i === 0,
            isEnd: i === days.length - 1,
            isMulti,
          });
        });
      } catch { /* skip */ }
    });
    externalEvents.forEach((e) => {
      try {
        const start = new Date(e.start);
        const end = e.end ? new Date(e.end) : start;
        if (isNaN(start.getTime())) return;
        const days = expandDays(start, isNaN(end.getTime()) ? start : end, e.all_day);
        const isMulti = days.length > 1;
        days.forEach((d, i) => {
          list.push({
            kind: "ext",
            id: e.id,
            date: d,
            title: e.title || "Calendar Event",
            color: e.provider === "outlook" ? "#0078d4" : "#34a853",
            time: e.all_day ? "All day" : (i === 0 ? format(start, "h:mm a") : "→"),
            raw: e,
            isStart: i === 0,
            isEnd: i === days.length - 1,
            isMulti,
          });
        });
      } catch { /* skip */ }
    });
    return list.sort((a, b) => {
      const diff = a.date.getTime() - b.date.getTime();
      if (diff !== 0) return diff;
      // multi-day events first within a day
      return (b.isMulti ? 1 : 0) - (a.isMulti ? 1 : 0);
    });
  }, [appointments, externalEvents, pageMap]);

  const monthStart = startOfMonth(cursor);
  const monthEnd = endOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  const days: Date[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);

  const entriesByDay = useMemo(() => {
    const m = new Map<string, CalEntry[]>();
    entries.forEach((e) => {
      const k = format(e.date, "yyyy-MM-dd");
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    });
    return m;
  }, [entries]);

  const today = new Date();
  const monthAppts = entries.filter((e) => e.kind === "appt" && e.isStart && isSameMonth(e.date, cursor)).length;
  const monthExt = entries.filter((e) => e.kind === "ext" && e.isStart && isSameMonth(e.date, cursor)).length;

  return (
    <div className="calendar-full-bleed flex flex-col h-full bg-background w-full rounded-xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="h-9 w-9 p-0 rounded-lg" onClick={() => setCursor(subMonths(cursor, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h3 className="text-base font-semibold min-w-[140px] text-center">{format(cursor, "MMMM yyyy")}</h3>
          <Button variant="outline" size="sm" className="h-9 w-9 p-0 rounded-lg" onClick={() => setCursor(addMonths(cursor, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="secondary" size="sm" className="h-9 text-xs font-medium rounded-lg px-4" onClick={() => setCursor(new Date())}>
            Today
          </Button>
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" /> {monthAppts} bookings
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarSync className="h-3 w-3" /> {monthExt} synced
          </span>
        </div>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 border-b border-border">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="px-2 py-2 text-xs font-medium text-muted-foreground text-center">
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 auto-rows-fr flex-1 min-h-0">
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const dayEntries = entriesByDay.get(key) || [];
          const inMonth = isSameMonth(day, cursor);
          const isToday = isSameDay(day, today);
          const visible = dayEntries.slice(0, 4);
          const overflow = dayEntries.length - visible.length;

          return (
            <div
              key={key}
              className={`min-h-[100px] border-b border-r border-border p-1 flex flex-col gap-0.5 ${
                inMonth ? "bg-background" : "bg-muted/30"
              }`}
            >
              <div className="flex items-center justify-center mb-0.5">
                <span
                  className={`text-xs font-medium inline-flex items-center justify-center h-7 w-7 rounded-full ${
                    isToday
                      ? "bg-primary text-primary-foreground"
                      : inMonth
                      ? "text-foreground hover:bg-muted/60"
                      : "text-muted-foreground/50"
                  }`}
                >
                  {format(day, "d")}
                </span>
              </div>
              <div className="flex flex-col gap-0.5 overflow-hidden flex-1">
                {visible.map((e) => (
                  <Popover key={e.kind + e.id}>
                    <PopoverTrigger asChild>
                      <button
                        className={`text-left text-[11px] leading-tight px-2 py-[3px] truncate hover:brightness-95 transition-all w-full ${
                          e.isMulti
                            ? `${e.isStart ? "rounded-l-sm" : ""} ${e.isEnd ? "rounded-r-sm" : ""}`
                            : "rounded-sm"
                        }`}
                        style={{
                          backgroundColor: e.color,
                          color: "#ffffff",
                        }}
                        title={`${e.time} · ${e.title}`}
                      >
                        {e.isMulti && !e.isStart ? (
                          <span className="opacity-90">{e.title}</span>
                        ) : (
                          <span className="font-medium">{e.title}</span>
                        )}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 text-xs space-y-1.5" align="start">
                      <div className="flex items-center gap-2">
                        <div className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: e.color }} />
                        <p className="font-semibold text-sm leading-tight">{e.title}</p>
                      </div>
                      <p className="text-muted-foreground">{format(e.date, "EEE, MMM d · h:mm a")}</p>
                      {e.kind === "ext" ? (
                        <div className="flex items-center gap-1.5 pt-1 border-t">
                          <CalendarSync className="h-3 w-3 text-muted-foreground" />
                          <span className="capitalize text-muted-foreground">
                            {e.raw.provider} · {e.raw.calendar_email || "synced"}
                          </span>
                        </div>
                      ) : (
                        <div className="pt-1 border-t">
                          <span className="text-muted-foreground">
                            {pageMap.get(e.raw.booking_page_id)?.title || "Booking"}
                          </span>
                        </div>
                      )}
                    </PopoverContent>
                  </Popover>
                ))}
                {overflow > 0 && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="text-[11px] text-muted-foreground hover:text-foreground px-1.5 text-left py-0.5 rounded-sm hover:bg-muted/50 transition-colors">
                        +{overflow} more
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-72 max-h-80 overflow-y-auto space-y-1.5" align="start">
                      <p className="text-xs font-semibold mb-1">{format(day, "EEE, MMM d")}</p>
                      {dayEntries.map((e) => (
                        <div
                          key={e.kind + e.id}
                          className="text-xs px-2 py-1.5 rounded-sm flex items-center gap-2"
                          style={{ backgroundColor: e.color + "15", borderLeft: `3px solid ${e.color}` }}
                        >
                          <div className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: e.color }} />
                          <div>
                            <div className="font-medium">{e.title}</div>
                            <div className="text-muted-foreground text-[10px]">{e.time}</div>
                          </div>
                        </div>
                      ))}
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
