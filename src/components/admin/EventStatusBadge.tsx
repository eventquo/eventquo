import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export const EVENT_STATUSES = [
  { value: "inquiry", label: "Inquiry", color: "bg-blue-100 text-blue-800 border-blue-200" },
  { value: "booking", label: "Booking", color: "bg-amber-100 text-amber-800 border-amber-200" },
  { value: "booked", label: "Booked", color: "bg-green-100 text-green-800 border-green-200" },
  { value: "cancelled", label: "Cancelled", color: "bg-red-100 text-red-800 border-red-200" },
  { value: "lost", label: "Lost", color: "bg-gray-200 text-gray-800 border-gray-300" },
  { value: "draft", label: "Draft", color: "bg-muted text-muted-foreground border-border" },
  { value: "published", label: "Live", color: "bg-accent/10 text-accent border-accent/20" },
  { value: "editing", label: "Editing", color: "bg-orange-100 text-orange-800 border-orange-200" },
  { value: "complete", label: "Complete", color: "bg-emerald-100 text-emerald-800 border-emerald-200" },
] as const;

export function getStatusConfig(status: string) {
  return EVENT_STATUSES.find((s) => s.value === status) || EVENT_STATUSES[5]; // default to draft
}

interface EventStatusBadgeProps {
  status: string;
  className?: string;
}

/** Read-only pill badge */
export function EventStatusBadge({ status, className }: EventStatusBadgeProps) {
  const cfg = getStatusConfig(status);
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 text-[10px] font-sans font-semibold tracking-widest uppercase rounded-full border",
        cfg.color,
        className,
      )}
    >
      {cfg.label}
    </span>
  );
}

interface EventStatusSelectProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** Dropdown selector with color-coded items */
export function EventStatusSelect({ value, onChange, disabled }: EventStatusSelectProps) {
  const cfg = getStatusConfig(value);

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger
        className={cn(
          "h-auto w-auto gap-1.5 border rounded-full px-3 py-1 text-[10px] font-sans font-semibold tracking-widest uppercase focus:ring-0 focus:ring-offset-0",
          cfg.color,
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {EVENT_STATUSES.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            <span className="flex items-center gap-2">
              <span className={cn("w-2 h-2 rounded-full", s.color.split(" ")[0])} />
              {s.label}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
