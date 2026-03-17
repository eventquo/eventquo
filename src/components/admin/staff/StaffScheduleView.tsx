import { CalendarCheck, Clock, MapPin, User } from "lucide-react";

interface ScheduleBlock {
  assignmentId: string;
  blockId: string;
  blockTitle: string;
  blockStartTime: string | null;
  blockItemDate: string | null;
  tripId: string;
  tripName: string;
  tripDestination: string | null;
  staffName: string;
  staffUserId: string;
}

interface Props {
  blocks: ScheduleBlock[];
}

const StaffScheduleView = ({ blocks }: Props) => {
  // Group by date
  const byDate = new Map<string, ScheduleBlock[]>();
  for (const b of blocks) {
    const dateKey = b.blockItemDate || "unscheduled";
    if (!byDate.has(dateKey)) byDate.set(dateKey, []);
    byDate.get(dateKey)!.push(b);
  }

  // Sort dates
  const sortedDates = Array.from(byDate.keys()).sort((a, b) => {
    if (a === "unscheduled") return 1;
    if (b === "unscheduled") return -1;
    return a.localeCompare(b);
  });

  // Filter to upcoming only (today and forward)
  const today = new Date().toISOString().slice(0, 10);
  const upcomingDates = sortedDates.filter(d => d === "unscheduled" || d >= today);

  if (blocks.length === 0) {
    return (
      <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
        <CalendarCheck className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground font-sans">No upcoming assignments.</p>
        <p className="text-xs text-muted-foreground mt-1">Assign staff to time blocks on event detail pages.</p>
      </div>
    );
  }

  if (upcomingDates.length === 0) {
    return (
      <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
        <CalendarCheck className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground font-sans">No upcoming scheduled assignments.</p>
        <p className="text-xs text-muted-foreground mt-1">All current assignments are in the past.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {upcomingDates.map((dateKey) => {
        const dayBlocks = byDate.get(dateKey)!;
        // Sort by time
        dayBlocks.sort((a, b) => {
          if (!a.blockStartTime) return 1;
          if (!b.blockStartTime) return -1;
          return a.blockStartTime.localeCompare(b.blockStartTime);
        });

        const dateLabel = dateKey === "unscheduled"
          ? "Unscheduled"
          : new Date(dateKey + "T00:00:00").toLocaleDateString("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              year: "numeric",
            });

        const isToday = dateKey === today;

        return (
          <div key={dateKey}>
            <div className="flex items-center gap-2 mb-2">
              {isToday && <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />}
              <h3 className={`text-sm font-semibold ${isToday ? "text-primary" : "text-foreground"}`}>
                {isToday ? "Today" : dateLabel}
              </h3>
              <span className="text-xs text-muted-foreground">({dayBlocks.length} assignment{dayBlocks.length !== 1 ? "s" : ""})</span>
            </div>
            <div className="space-y-2 ml-1">
              {dayBlocks.map((block) => (
                <div
                  key={block.assignmentId}
                  className="bg-card border border-border rounded-lg px-4 py-3 flex items-center gap-4 hover:border-primary/30 transition-colors"
                >
                  {block.blockStartTime && (
                    <div className="shrink-0 w-14 text-center">
                      <span className="text-sm font-mono font-bold text-foreground">
                        {block.blockStartTime.slice(0, 5)}
                      </span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{block.blockTitle}</p>
                    <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <CalendarCheck className="w-3 h-3" /> {block.tripName}
                      </span>
                      {block.tripDestination && (
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {block.tripDestination}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 bg-muted rounded-full px-3 py-1">
                    <User className="w-3 h-3 text-muted-foreground" />
                    <span className="text-xs font-medium text-foreground">{block.staffName}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export type { ScheduleBlock };
export default StaffScheduleView;
