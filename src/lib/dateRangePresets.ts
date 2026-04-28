/**
 * Resolves a dynamic-date filter value into a [from, to] window.
 * Used by the FilterSidebar pipeline cascade and the created_at filter.
 */
export type DateRangePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "last_week"
  | "this_month"
  | "last_month"
  | "last_7_days"
  | "last_30_days"
  | "last_90_days"
  | "this_year"
  | "custom";

export interface DynamicDateValue {
  preset?: DateRangePreset | "";
  from?: string;
  to?: string;
}

export const DATE_PRESETS: { val: DateRangePreset; label: string }[] = [
  { val: "today", label: "Today" },
  { val: "yesterday", label: "Yesterday" },
  { val: "this_week", label: "This Week" },
  { val: "last_week", label: "Last Week" },
  { val: "this_month", label: "This Month" },
  { val: "last_month", label: "Last Month" },
  { val: "last_7_days", label: "Last 7 Days" },
  { val: "last_30_days", label: "Last 30 Days" },
  { val: "last_90_days", label: "Last 90 Days" },
  { val: "this_year", label: "This Year" },
];

export function resolveDateRange(value: DynamicDateValue | undefined | null): {
  from: Date | null;
  to: Date | null;
} {
  if (!value || !value.preset) return { from: null, to: null };
  const now = new Date();
  const sod = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let from: Date | null = null;
  let to: Date | null = null;
  switch (value.preset) {
    case "today": from = sod; to = now; break;
    case "yesterday": { const y = new Date(sod); y.setDate(y.getDate() - 1); from = y; to = sod; break; }
    case "this_week": { const d = new Date(sod); d.setDate(d.getDate() - d.getDay()); from = d; to = now; break; }
    case "last_week": { const d = new Date(sod); d.setDate(d.getDate() - d.getDay() - 7); from = d; const e = new Date(d); e.setDate(e.getDate() + 7); to = e; break; }
    case "this_month": from = new Date(now.getFullYear(), now.getMonth(), 1); to = now; break;
    case "last_month": from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 1); break;
    case "last_7_days": { const d = new Date(sod); d.setDate(d.getDate() - 7); from = d; to = now; break; }
    case "last_30_days": { const d = new Date(sod); d.setDate(d.getDate() - 30); from = d; to = now; break; }
    case "last_90_days": { const d = new Date(sod); d.setDate(d.getDate() - 90); from = d; to = now; break; }
    case "this_year": from = new Date(now.getFullYear(), 0, 1); to = now; break;
    case "custom":
      if (value.from) from = new Date(value.from);
      if (value.to) to = new Date(value.to + "T23:59:59");
      break;
  }
  return { from, to };
}
