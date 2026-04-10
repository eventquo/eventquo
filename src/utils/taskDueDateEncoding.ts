/**
 * Encoding for `days_before_event` column in event_task_template_items.
 *
 * Convention:
 *   positive number  → days BEFORE event
 *   0                → day of event
 *   -1               → due immediately (on creation)
 *   <= -1000         → days AFTER event, encoded as -(1000 + daysAfter)
 *                      e.g. 5 days after = -1005, 1 day after = -1001
 */

const AFTER_OFFSET = 1000;

export const DUE_IMMEDIATE = -1;

export function isDueImmediate(value: number): boolean {
  return value === DUE_IMMEDIATE;
}

export function isDaysAfterEvent(value: number): boolean {
  return value <= -AFTER_OFFSET;
}

export function isDaysBeforeEvent(value: number): boolean {
  return value >= 0;
}

/** Get the number of days after the event from the encoded value. */
export function decodeDaysAfter(value: number): number {
  return -(value + AFTER_OFFSET);
}

/** Encode a number of days after the event into the stored value. */
export function encodeDaysAfter(daysAfter: number): number {
  return -(daysAfter + AFTER_OFFSET);
}

/** Human-readable label for a days_before_event value. */
export function dueDateLabel(value: number): string {
  if (isDueImmediate(value)) return "Due immediately";
  if (isDaysAfterEvent(value)) {
    const d = decodeDaysAfter(value);
    return d === 0 ? "Day of event" : `${d} day${d !== 1 ? "s" : ""} after event`;
  }
  if (value === 0) return "Day of event";
  return `${value} day${value !== 1 ? "s" : ""} before event`;
}

/** Determine the due mode for the form select. */
export function getDueMode(value: number): "immediate" | "before" | "after" {
  if (isDueImmediate(value)) return "immediate";
  if (isDaysAfterEvent(value)) return "after";
  return "before";
}

/** Get the display number of days (always positive) for the form input. */
export function getDueNumber(value: number): number {
  if (isDueImmediate(value)) return 7;
  if (isDaysAfterEvent(value)) return decodeDaysAfter(value);
  return value;
}
