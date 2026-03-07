import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, addMonths, startOfWeek, endOfWeek, isWithinInterval, parseISO, isToday } from "date-fns";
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
  onDateClick?: (date: Date) => void;
  onBlockDate?: (date: Date) => void;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const EventCalendar = ({ events, eventTypes, blockedDates, selectedTypeFilter, onDateClick, onBlockDate }: EventCalendarProps) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<"month" | "quarter">("quarter");
  const navigate = useNavigate();

  const monthsToShow = viewMode === "quarter" ? 3 : 1;
  const months = Array.from({ length: monthsToShow }, (_, i) => addMonths(currentDate, i));

  const nav = (dir: number) => {
    setCurrentDate(prev => addMonths(prev, dir * monthsToShow));
  };

  const dateEventMap = useMemo(() => {
    const map: Record<string, { event: EventData; color: string; typeName: string }[]> = {};
    const filtered = selectedTypeFilter
      ? events.filter(e => e.event_type_id === selectedTypeFilter)
      : events;

    filtered.forEach(event => {
      if (!event.start_date) return;
      const start = parseISO(event.start_date);
      const end = event.end_date ? parseISO(event.end_date) : start;
      const days = eachDayOfInterval({ start, end });
      const et = eventTypes.find(t => t.id === event.event_type_id);
      const typeColor = et?.color || "#c9a96e";
      const typeName = et?.name || "";

      days.forEach(day => {
        const key = format(day, "yyyy-MM-dd");
        if (!map[key]) map[key] = [];
        map[key].push({ event, color: typeColor, typeName });
      });
    });
    return map;
  }, [events, eventTypes, selectedTypeFilter]);

  const isBlocked = (date: Date) =>
    blockedDates.some(bd => isWithinInterval(date, { start: parseISO(bd.start_date), end: parseISO(bd.end_date) }));

  const getBlockedLabel = (date: Date) =>
    blockedDates.find(bd => isWithinInterval(date, { start: parseISO(bd.start_date), end: parseISO(bd.end_date) }))?.label || "Blocked";

  const handleDayClick = (dayEvents: { event: EventData; color: string }[]) => {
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
        <h3 className="text-xs font-serif font-semibold text-foreground text-center mb-1.5 tracking-wide uppercase">
          {format(monthDate, "MMMM yyyy")}
        </h3>
        <div className="grid grid-cols-7">
          {WEEKDAYS.map(d => (
            <div key={d} className="text-[9px] font-sans font-semibold text-muted-foreground text-center py-0.5 uppercase tracking-wider">
              {d}
            </div>
          ))}
          {days.map(day => {
            const key = format(day, "yyyy-MM-dd");
            const dayEvents = dateEventMap[key] || [];
            const blocked = isBlocked(day);
            const inMonth = isSameMonth(day, monthDate);
            const today = isToday(day);

            const dayContent = (
              <button
                onClick={() => {
                  if (dayEvents.length > 0) handleDayClick(dayEvents);
                  else if (onDateClick) onDateClick(day);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (onBlockDate) onBlockDate(day);
                }}
                className={cn(
                  "relative w-full aspect-square flex items-center justify-center text-[11px] rounded-full transition-all",
                  inMonth ? "text-foreground" : "text-muted-foreground/30",
                  today && "font-bold ring-1 ring-primary/40",
                  blocked && inMonth && "bg-destructive/10",
                  dayEvents.length > 0 && inMonth && "cursor-pointer hover:scale-110",
                  dayEvents.length === 0 && !blocked && "hover:bg-muted/50",
                )}
              >
                {/* Colored ring for events */}
                {dayEvents.length > 0 && inMonth && (
                  <span
                    className="absolute inset-0.5 rounded-full border-2"
                    style={{ borderColor: dayEvents[0].color }}
                  />
                )}

                {/* Multiple event indicator */}
                {dayEvents.length > 1 && inMonth && (
                  <span
                    className="absolute inset-[3px] rounded-full border-2 border-dashed opacity-50"
                    style={{ borderColor: dayEvents.length > 1 ? dayEvents[1]?.color : dayEvents[0].color }}
                  />
                )}

                <span className="relative z-10">{format(day, "d")}</span>

                {/* Blocked indicator */}
                {blocked && inMonth && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-5 h-[1.5px] bg-destructive/60 rotate-45 rounded-full" />
                  </div>
                )}
              </button>
            );

            // Wrap with HoverCard if there are events
            if (dayEvents.length > 0 && inMonth) {
              return (
                <HoverCard key={key} openDelay={200} closeDelay={100}>
                  <HoverCardTrigger asChild>{dayContent}</HoverCardTrigger>
                  <HoverCardContent className="w-56 p-3" side="top" align="center">
                    <p className="text-[10px] font-sans font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                      {format(day, "MMM d, yyyy")}
                    </p>
                    <div className="space-y-2">
                      {dayEvents.slice(0, 4).map((de, i) => (
                        <button
                          key={i}
                          onClick={() => navigate(`/admin/events/${de.event.id}`)}
                          className="w-full text-left flex items-start gap-2 hover:bg-muted/50 rounded p-1 -m-1 transition-colors"
                        >
                          <span className="w-2 h-2 rounded-full mt-1 shrink-0" style={{ backgroundColor: de.color }} />
                          <div className="min-w-0">
                            <p className="text-xs font-sans font-medium text-foreground truncate">{de.event.name}</p>
                            {de.typeName && (
                              <p className="text-[10px] text-muted-foreground">{de.typeName}</p>
                            )}
                            {de.event.destination && (
                              <p className="text-[10px] text-muted-foreground truncate">{de.event.destination}</p>
                            )}
                            {de.event.clients && (
                              <p className="text-[10px] text-accent truncate">
                                {de.event.clients.first_name} {de.event.clients.last_name}
                              </p>
                            )}
                          </div>
                        </button>
                      ))}
                      {dayEvents.length > 4 && (
                        <p className="text-[10px] text-muted-foreground">+{dayEvents.length - 4} more</p>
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
    <div className="border border-border rounded-lg bg-card p-4 max-h-[50vh] overflow-auto">
      {/* Controls */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => nav(-1)}>
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCurrentDate(new Date())} className="text-[10px] h-7 px-2 font-sans uppercase tracking-wider">
            Today
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => nav(1)}>
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-0.5 bg-muted rounded-md p-0.5">
          <button
            onClick={() => setViewMode("month")}
            className={cn(
              "px-2.5 py-1 text-[10px] font-sans rounded transition-colors uppercase tracking-wider",
              viewMode === "month" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Month
          </button>
          <button
            onClick={() => setViewMode("quarter")}
            className={cn(
              "px-2.5 py-1 text-[10px] font-sans rounded transition-colors uppercase tracking-wider",
              viewMode === "quarter" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Quarter
          </button>
        </div>
      </div>

      {/* Calendar grid */}
      <div className={cn(
        "flex gap-4",
        viewMode === "quarter" ? "flex-col sm:flex-row" : ""
      )}>
        {months.map(m => renderMonth(m))}
      </div>
    </div>
  );
};

export default EventCalendar;
