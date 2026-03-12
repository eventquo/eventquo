import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, addMonths, startOfWeek, endOfWeek, isWithinInterval, parseISO, isToday, isBefore, startOfDay } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";

interface EventData {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  event_type_id: string | null;
  destination?: string | null;
  clients?: { first_name: string; last_name: string } | null;
}

interface EventTypeData {
  id: string;
  name: string;
  color: string;
}

interface BlockedDateData {
  id: string;
  start_date: string;
  end_date: string;
  label: string | null;
}

interface EventCalendarProps {
  events: EventData[];
  eventTypes: EventTypeData[];
  blockedDates: BlockedDateData[];
  selectedTypeFilter: string | null;
  selectedStatusFilter: string | null;
  onDateClick?: (date: Date) => void;
  onBlockDate?: (date: Date) => void;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const EventCalendar = ({ events, eventTypes, blockedDates, selectedTypeFilter, selectedStatusFilter, onDateClick, onBlockDate }: EventCalendarProps) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const navigate = useNavigate();

  const months = Array.from({ length: 3 }, (_, i) => addMonths(currentDate, i));

  const nav = (dir: number) => {
    // On mobile we step 1 month, on desktop 3
    const isMobile = window.innerWidth < 640;
    setCurrentDate(prev => addMonths(prev, dir * (isMobile ? 1 : 3)));
  };

  // Track which events are multi-day for connected backgrounds
  const multiDaySpans = useMemo(() => {
    const spans: Record<string, { eventId: string; color: string; isBooked: boolean; isFirst: boolean; isLast: boolean }[]> = {};
    let filtered = selectedTypeFilter
      ? events.filter(e => e.event_type_id === selectedTypeFilter)
      : events;
    if (selectedStatusFilter) {
      filtered = filtered.filter(e => e.status === selectedStatusFilter);
    }

    filtered.forEach(event => {
      if (!event.start_date) return;
      if (event.status === "cancelled" || event.status === "lost") return;
      const start = parseISO(event.start_date);
      const end = event.end_date ? parseISO(event.end_date) : start;
      if (start.getTime() === end.getTime()) return; // single-day, skip
      const days = eachDayOfInterval({ start, end });
      const et = eventTypes.find(t => t.id === event.event_type_id);
      const typeColor = et?.color || "#c9a96e";
      const isBooked = event.status === "booked";

      days.forEach((day, idx) => {
        const key = format(day, "yyyy-MM-dd");
        if (!spans[key]) spans[key] = [];
        spans[key].push({
          eventId: event.id,
          color: typeColor,
          isBooked,
          isFirst: idx === 0,
          isLast: idx === days.length - 1,
        });
      });
    });
    return spans;
  }, [events, eventTypes, selectedTypeFilter, selectedStatusFilter]);

  const dateEventMap = useMemo(() => {
    const map: Record<string, { event: EventData; color: string; typeName: string; isBooked: boolean }[]> = {};
    let filtered = selectedTypeFilter
      ? events.filter(e => e.event_type_id === selectedTypeFilter)
      : events;

    if (selectedStatusFilter) {
      filtered = filtered.filter(e => e.status === selectedStatusFilter);
    }

    filtered.forEach(event => {
      if (!event.start_date) return;
      if (event.status === "cancelled" || event.status === "lost") return;

      const start = parseISO(event.start_date);
      const end = event.end_date ? parseISO(event.end_date) : start;
      const days = eachDayOfInterval({ start, end });
      const et = eventTypes.find(t => t.id === event.event_type_id);
      const typeColor = et?.color || "#c9a96e";
      const typeName = et?.name || "";
      const isBooked = event.status === "booked";

      days.forEach(day => {
        const key = format(day, "yyyy-MM-dd");
        if (!map[key]) map[key] = [];
        map[key].push({ event, color: typeColor, typeName, isBooked });
      });
    });
    return map;
  }, [events, eventTypes, selectedTypeFilter, selectedStatusFilter]);

  const isBlocked = (date: Date) =>
    blockedDates.some(bd => isWithinInterval(date, { start: parseISO(bd.start_date), end: parseISO(bd.end_date) }));

  const getBlockedLabel = (date: Date) =>
    blockedDates.find(bd => isWithinInterval(date, { start: parseISO(bd.start_date), end: parseISO(bd.end_date) }))?.label || "Blocked";

  const handleDayClick = (dayEvents: { event: EventData; color: string; isBooked: boolean }[]) => {
    if (dayEvents.length === 1) {
      navigate(`/admin/events/${dayEvents[0].event.id}`);
    }
  };

  const renderMonth = (monthDate: Date) => {
    const monthStart = startOfMonth(monthDate);
    const monthEnd = endOfMonth(monthDate);
    const calendarStart = startOfWeek(monthStart);
    const calendarEnd = endOfWeek(monthEnd);
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    return (
      <div key={monthDate.toISOString()} className="flex-1 min-w-0">
        <h3 className="text-xs font-serif font-bold text-foreground text-center mb-1.5 tracking-widest uppercase">
          {format(monthDate, "MMM yyyy")}
        </h3>
        <div className="grid grid-cols-7 gap-0">
          {WEEKDAYS.map(d => (
            <div key={d} className="text-[8px] font-sans font-semibold text-muted-foreground text-center uppercase tracking-wider py-0.5">
              {d}
            </div>
          ))}
          {days.map(day => {
            const inMonth = isSameMonth(day, monthDate);
            if (!inMonth) {
              return <div key={format(day, "yyyy-MM-dd")} />;
            }

            const key = format(day, "yyyy-MM-dd");
            const dayEvents = dateEventMap[key] || [];
            const daySpans = multiDaySpans[key] || [];
            const blocked = isBlocked(day);
            const today = isToday(day);
            const isPast = isBefore(day, startOfDay(new Date())) && !today;
            const dayOfWeek = day.getDay(); // 0=Sun, 6=Sat

            // Determine multi-day strip styling for the primary span
            const primarySpan = daySpans[0];
            const hasStrip = !!primarySpan;
            const isStripStart = primarySpan?.isFirst || dayOfWeek === 0; // start or first col of row
            const isStripEnd = primarySpan?.isLast || dayOfWeek === 6; // end or last col of row

            const dayContent = (
              <button
                onClick={() => {
                  if (isPast) return;
                  if (dayEvents.length > 0) handleDayClick(dayEvents);
                  else if (onDateClick) onDateClick(day);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (isPast) return;
                  if (onBlockDate) onBlockDate(day);
                }}
                disabled={isPast}
                className={cn(
                  "relative w-full flex items-center justify-center text-[10px] h-6 sm:h-8 transition-all",
                  isPast ? "text-muted-foreground/40 cursor-not-allowed" : "text-foreground",
                  today && "font-bold",
                  blocked && !isPast && "bg-destructive/15",
                  dayEvents.length > 0 && !isPast && "cursor-pointer hover:scale-110",
                  dayEvents.length === 0 && !blocked && !isPast && "hover:bg-muted/40",
                )}
              >
                {/* Multi-day connected strip background */}
                {hasStrip && (
                  <div
                    className="absolute inset-y-1 sm:inset-y-1.5"
                    style={{
                      left: isStripStart ? '50%' : 0,
                      right: isStripEnd ? '50%' : 0,
                      backgroundColor: `${primarySpan.color}18`,
                      borderTopLeftRadius: isStripStart ? 9999 : 0,
                      borderBottomLeftRadius: isStripStart ? 9999 : 0,
                      borderTopRightRadius: isStripEnd ? 9999 : 0,
                      borderBottomRightRadius: isStripEnd ? 9999 : 0,
                    }}
                  />
                )}

                {dayEvents.length > 0 ? (
                  <span
                    className="relative z-10 w-5 h-5 rounded-full flex items-center justify-center"
                    style={{
                      backgroundColor: dayEvents[0].isBooked ? dayEvents[0].color : `${dayEvents[0].color}40`,
                      color: dayEvents[0].isBooked ? "white" : dayEvents[0].color,
                    }}
                  >
                    <span className="leading-none font-semibold">{format(day, "d")}</span>
                  </span>
                ) : (
                  <span className={cn("relative z-10 leading-none", today && "w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center")}>
                    {format(day, "d")}
                  </span>
                )}

                {dayEvents.length > 1 && (
                  <span
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full z-10"
                    style={{ backgroundColor: dayEvents[1].color }}
                  />
                )}

                {blocked && !isPast && (
                  <div className="absolute inset-0 pointer-events-none z-10">
                    <div className="absolute inset-0 bg-destructive/10 rounded-sm" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-5 h-[1.5px] bg-destructive/60 rotate-45" />
                      <div className="absolute w-5 h-[1.5px] bg-destructive/60 -rotate-45" />
                    </div>
                  </div>
                )}
              </button>
            );

            if (dayEvents.length > 0) {
              return (
                <HoverCard key={key} openDelay={200} closeDelay={100}>
                  <HoverCardTrigger asChild>{dayContent}</HoverCardTrigger>
                  <HoverCardContent className="w-52 p-2.5" side="top" align="center">
                    <p className="text-[9px] font-sans font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                      {format(day, "MMM d, yyyy")}
                    </p>
                    <div className="space-y-1.5">
                      {dayEvents.slice(0, 4).map((de, i) => (
                        <button
                          key={i}
                          onClick={() => navigate(`/admin/events/${de.event.id}`)}
                          className="w-full text-left flex items-start gap-1.5 hover:bg-muted/50 rounded p-0.5 transition-colors"
                        >
                          <span className="w-1.5 h-1.5 rounded-full mt-1 shrink-0" style={{ backgroundColor: de.color }} />
                          <div className="min-w-0">
                            <p className="text-[11px] font-sans font-medium text-foreground truncate">{de.event.name}</p>
                            {de.typeName && <p className="text-[9px] text-muted-foreground">{de.typeName}</p>}
                            {de.event.clients && (
                              <p className="text-[9px] text-accent truncate">
                                {de.event.clients.first_name} {de.event.clients.last_name}
                              </p>
                            )}
                          </div>
                        </button>
                      ))}
                      {dayEvents.length > 4 && (
                        <p className="text-[9px] text-muted-foreground">+{dayEvents.length - 4} more</p>
                      )}
                    </div>
                  </HoverCardContent>
                </HoverCard>
              );
            }

            return <div key={key}>{dayContent}</div>;
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="border border-border rounded-lg bg-card p-3 sm:p-4 flex flex-col">
      {/* Controls */}
      <div className="flex items-center justify-between mb-2 shrink-0">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => nav(-1)}>
            <ChevronLeft className="w-3 h-3" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCurrentDate(new Date())} className="text-[9px] h-6 px-2 font-sans uppercase tracking-wider">
            Today
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => nav(1)}>
            <ChevronRight className="w-3 h-3" />
          </Button>
        </div>
        <span className="text-[10px] font-sans text-muted-foreground tracking-wide">
          {format(months[0], "MMM")} — {format(months[2], "MMM yyyy")}
        </span>
      </div>

      {/* Calendar grid */}
      <div className="flex gap-0 flex-1 min-h-0">
        {/* Mobile: only first month; Desktop: all 3 */}
        <div className="sm:hidden w-full">{renderMonth(months[0])}</div>
        <div className="hidden sm:contents">
          {months.map((m, i) => (
            <div key={m.toISOString()} className={cn("flex-1 min-w-0 flex", i < months.length - 1 && "border-r border-border pr-4 mr-4")}>
              <div className="flex-1">{renderMonth(m)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default EventCalendar;
