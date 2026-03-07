import { useState, useMemo } from "react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, isWithinInterval, parseISO, isToday } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface EventData {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  event_type_id: string | null;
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

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const EventCalendar = ({ events, eventTypes, blockedDates, selectedTypeFilter, onDateClick, onBlockDate }: EventCalendarProps) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<"month" | "quarter">("month");

  const monthsToShow = viewMode === "quarter" ? 3 : 1;
  const months = Array.from({ length: monthsToShow }, (_, i) => addMonths(currentDate, i));

  const navigate = (dir: number) => {
    setCurrentDate(prev => addMonths(prev, dir * monthsToShow));
  };

  // Build a map of date -> events for quick lookup
  const dateEventMap = useMemo(() => {
    const map: Record<string, { event: EventData; color: string }[]> = {};
    const filtered = selectedTypeFilter
      ? events.filter(e => e.event_type_id === selectedTypeFilter)
      : events;

    filtered.forEach(event => {
      if (!event.start_date) return;
      const start = parseISO(event.start_date);
      const end = event.end_date ? parseISO(event.end_date) : start;
      const days = eachDayOfInterval({ start, end });
      const typeColor = eventTypes.find(t => t.id === event.event_type_id)?.color || "#c9a96e";

      days.forEach(day => {
        const key = format(day, "yyyy-MM-dd");
        if (!map[key]) map[key] = [];
        map[key].push({ event, color: typeColor });
      });
    });
    return map;
  }, [events, eventTypes, selectedTypeFilter]);

  // Build blocked date set
  const isBlocked = (date: Date) => {
    return blockedDates.some(bd => {
      const start = parseISO(bd.start_date);
      const end = parseISO(bd.end_date);
      return isWithinInterval(date, { start, end });
    });
  };

  const getBlockedLabel = (date: Date) => {
    const bd = blockedDates.find(bd => {
      const start = parseISO(bd.start_date);
      const end = parseISO(bd.end_date);
      return isWithinInterval(date, { start, end });
    });
    return bd?.label || "Blocked";
  };

  const renderMonth = (monthDate: Date) => {
    const monthStart = startOfMonth(monthDate);
    const monthEnd = endOfMonth(monthDate);
    const calendarStart = startOfWeek(monthStart);
    const calendarEnd = endOfWeek(monthEnd);
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    return (
      <div key={monthDate.toISOString()} className="flex-1 min-w-0">
        <h3 className="text-sm font-serif font-medium text-foreground text-center mb-2">
          {format(monthDate, "MMMM yyyy")}
        </h3>
        <div className="grid grid-cols-7 gap-px">
          {WEEKDAYS.map(d => (
            <div key={d} className="text-[10px] font-sans font-medium text-muted-foreground text-center py-1">
              {d}
            </div>
          ))}
          {days.map(day => {
            const key = format(day, "yyyy-MM-dd");
            const dayEvents = dateEventMap[key] || [];
            const blocked = isBlocked(day);
            const inMonth = isSameMonth(day, monthDate);
            const today = isToday(day);

            return (
              <button
                key={key}
                onClick={() => {
                  if (onDateClick) onDateClick(day);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (onBlockDate) onBlockDate(day);
                }}
                className={cn(
                  "relative aspect-square flex flex-col items-center justify-center text-xs rounded-md transition-colors",
                  inMonth ? "text-foreground" : "text-muted-foreground/40",
                  today && "font-bold",
                  blocked && inMonth && "bg-destructive/10",
                  !blocked && dayEvents.length === 0 && "hover:bg-accent/10",
                )}
                title={blocked ? getBlockedLabel(day) : dayEvents.map(e => e.event.name).join(", ") || undefined}
              >
                {/* Color dots for events */}
                {dayEvents.length > 0 && inMonth && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div
                      className="w-7 h-7 rounded-full opacity-20"
                      style={{ backgroundColor: dayEvents[0].color }}
                    />
                  </div>
                )}

                <span className="relative z-10">{format(day, "d")}</span>

                {/* Event dots */}
                {dayEvents.length > 0 && inMonth && (
                  <div className="absolute bottom-0.5 flex gap-0.5">
                    {dayEvents.slice(0, 3).map((de, i) => (
                      <span
                        key={i}
                        className="w-1 h-1 rounded-full"
                        style={{ backgroundColor: de.color }}
                      />
                    ))}
                    {dayEvents.length > 3 && (
                      <span className="text-[6px] text-muted-foreground leading-none">+</span>
                    )}
                  </div>
                )}

                {/* Blocked indicator */}
                {blocked && inMonth && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-6 h-[1.5px] bg-destructive/50 rotate-45 rounded-full" />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="border border-border rounded-lg bg-card p-4">
      {/* Controls */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCurrentDate(new Date())} className="text-xs">
            Today
          </Button>
          <Button variant="ghost" size="sm" onClick={() => navigate(1)}>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
          <button
            onClick={() => setViewMode("month")}
            className={cn(
              "px-3 py-1 text-xs font-sans rounded transition-colors",
              viewMode === "month" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Month
          </button>
          <button
            onClick={() => setViewMode("quarter")}
            className={cn(
              "px-3 py-1 text-xs font-sans rounded transition-colors",
              viewMode === "quarter" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Quarter
          </button>
        </div>
      </div>

      {/* Calendar grid */}
      <div className={cn(
        "flex gap-6",
        viewMode === "quarter" ? "flex-col sm:flex-row" : ""
      )}>
        {months.map(m => renderMonth(m))}
      </div>
    </div>
  );
};

export default EventCalendar;
