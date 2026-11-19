// V2 Flow Trigger Catalogue — Simplified triggers with behavior system

export type TriggerBehavior = "start" | "pull" | "stop";

export interface TriggerDefV2 {
  value: string;
  label: string;
  entity: string;
  dbEvent: string;
  /** Color theme for this trigger type */
  color: string;
  /** Sub-options shown in config sidebar */
  subOptions?: { value: string; label: string }[];
  /** Type of sub-option selector: "toggle" | "dropdown" */
  subOptionType?: "toggle" | "dropdown";
  subOptionLabel?: string;
  /** Whether this trigger needs a dynamic picker (e.g. tag selector) */
  dynamicParam?: "tag_select" | "tag_or_group_select" | "lead_type_select" | "appointment_type_select" | "form_select" | "event_type_select" | "contact_date_select";
  dynamicLabel?: string;
}

/** Tailwind color classes per trigger type */
export const TRIGGER_COLORS: Record<string, { text: string; bg: string; border: string; icon: string }> = {
  contact_created: { text: "text-violet-600", bg: "bg-violet-500/10", border: "border-violet-400/40", icon: "text-violet-500" },
  contact_type_changed: { text: "text-amber-600", bg: "bg-amber-500/10", border: "border-amber-400/40", icon: "text-amber-500" },
  tag_added:       { text: "text-teal-600",   bg: "bg-teal-500/10",   border: "border-teal-400/40",   icon: "text-teal-500" },
  event_created_deleted: { text: "text-pink-600", bg: "bg-pink-500/10", border: "border-pink-400/40", icon: "text-pink-500" },
  booking_link_status:   { text: "text-sky-600",  bg: "bg-sky-500/10",  border: "border-sky-400/40",  icon: "text-sky-500" },
  appointment_status:    { text: "text-indigo-600", bg: "bg-indigo-500/10", border: "border-indigo-400/40", icon: "text-indigo-500" },
  form_status:           { text: "text-orange-600", bg: "bg-orange-500/10", border: "border-orange-400/40", icon: "text-orange-500" },
  contact_date:          { text: "text-rose-600", bg: "bg-rose-500/10", border: "border-rose-400/40", icon: "text-rose-500" },
  invoice_status:        { text: "text-emerald-600", bg: "bg-emerald-500/10", border: "border-emerald-400/40", icon: "text-emerald-500" },
};

export const FLOW_TRIGGERS_V2: TriggerDefV2[] = [
  {
    value: "contact_created",
    label: "Contact Created",
    entity: "contact",
    dbEvent: "created",
    color: "violet",
  },
  {
    value: "tag_added",
    label: "Tag Added",
    entity: "contact",
    dbEvent: "tag_added",
    color: "teal",
    dynamicParam: "tag_or_group_select",
    dynamicLabel: "Select tags or a tag group",
  },
  {
    value: "contact_type_changed",
    label: "Lead Type Changed",
    entity: "contact",
    dbEvent: "type_changed",
    color: "amber",
    dynamicParam: "lead_type_select",
    dynamicLabel: "Trigger when changed to",
  },
  {
    value: "contact_date",
    label: "Date Reached",
    entity: "contact",
    dbEvent: "contact_date",
    color: "rose",
    dynamicParam: "contact_date_select",
    dynamicLabel: "Date field",
  },
  {
    value: "event_created_deleted",
    label: "Event Created / Deleted",
    entity: "event",
    dbEvent: "event_status",
    color: "pink",
    subOptions: [
      { value: "created", label: "Created" },
      { value: "deleted", label: "Deleted" },
    ],
    subOptionType: "toggle",
    subOptionLabel: "Event action",
    dynamicParam: "event_type_select",
    dynamicLabel: "Event type",
  },
  {
    value: "booking_link_status",
    label: "Booking Link Created / Completed",
    entity: "booking",
    dbEvent: "booking_link_status",
    color: "sky",
    subOptions: [
      { value: "created", label: "Created" },
      { value: "completed", label: "Completed" },
    ],
    subOptionType: "toggle",
    subOptionLabel: "Booking link status",
  },
  {
    value: "appointment_status",
    label: "Appointment Booked / Updated / Canceled",
    entity: "appointment",
    dbEvent: "appointment_status",
    color: "indigo",
    subOptions: [
      { value: "booked", label: "Booked" },
      { value: "updated", label: "Updated" },
      { value: "canceled", label: "Canceled" },
    ],
    subOptionType: "dropdown",
    subOptionLabel: "Appointment status",
    dynamicParam: "appointment_type_select",
    dynamicLabel: "Appointment Type",
  },
  {
    value: "form_status",
    label: "Form Submitted / Updated",
    entity: "form",
    dbEvent: "form_status",
    color: "orange",
    subOptions: [
      { value: "submitted", label: "Submitted" },
      { value: "updated", label: "Updated" },
    ],
    subOptionType: "toggle",
    subOptionLabel: "Form status",
    dynamicParam: "form_select",
    dynamicLabel: "Which forms",
  },
  {
    value: "invoice_status",
    label: "Invoice Created / Due / Paid / Canceled",
    entity: "payment",
    dbEvent: "invoice_status",
    color: "emerald",
    subOptions: [
      { value: "created", label: "Created" },
      { value: "due", label: "Due" },
      { value: "paid", label: "Paid" },
      { value: "canceled", label: "Canceled" },
    ],
    subOptionType: "dropdown",
    subOptionLabel: "Invoice status",
  },
];

export const getTriggerDefV2 = (value: string): TriggerDefV2 | undefined =>
  FLOW_TRIGGERS_V2.find((t) => t.value === value);

export const BEHAVIOR_VISUALS: Record<TriggerBehavior, { color: string; shape: string; label: string; description: string }> = {
  start: {
    color: "emerald",
    shape: "circle",
    label: "Start",
    description: "Begins a new flow for a contact when the event occurs",
  },
  pull: {
    color: "amber",
    shape: "chevron",
    label: "Pull / Jump",
    description: "Pulls an in-flow contact directly to this trigger location, skipping intermediate steps",
  },
  stop: {
    color: "red",
    shape: "octagon",
    label: "Stop",
    description: "Permanently halts and removes the contact from this flow",
  },
};
