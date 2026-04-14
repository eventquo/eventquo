// V2 Flow Trigger Catalogue — Simplified triggers with behavior system

export type TriggerBehavior = "start" | "pull" | "stop";

export interface TriggerDefV2 {
  value: string;
  label: string;
  entity: string;
  dbEvent: string;
  /** Sub-options shown in config sidebar */
  subOptions?: { value: string; label: string }[];
  /** Type of sub-option selector: "toggle" | "dropdown" */
  subOptionType?: "toggle" | "dropdown";
  subOptionLabel?: string;
  /** Whether this trigger needs a dynamic picker (e.g. tag selector) */
  dynamicParam?: "tag_select";
  dynamicLabel?: string;
}

export const FLOW_TRIGGERS_V2: TriggerDefV2[] = [
  {
    value: "contact_created",
    label: "Contact Created",
    entity: "contact",
    dbEvent: "created",
  },
  {
    value: "tag_added",
    label: "Tag Added",
    entity: "contact",
    dbEvent: "tag_added",
    dynamicParam: "tag_select",
    dynamicLabel: "Select which tag",
  },
  {
    value: "event_created_deleted",
    label: "Event Created / Deleted",
    entity: "event",
    dbEvent: "event_status",
    subOptions: [
      { value: "created", label: "Created" },
      { value: "deleted", label: "Deleted" },
    ],
    subOptionType: "toggle",
    subOptionLabel: "Event action",
  },
  {
    value: "booking_link_status",
    label: "Booking Link Created / Completed",
    entity: "booking",
    dbEvent: "booking_link_status",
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
    subOptions: [
      { value: "booked", label: "Booked" },
      { value: "updated", label: "Updated" },
      { value: "canceled", label: "Canceled" },
    ],
    subOptionType: "dropdown",
    subOptionLabel: "Appointment status",
  },
  {
    value: "form_status",
    label: "Form Submitted / Updated",
    entity: "form",
    dbEvent: "form_status",
    subOptions: [
      { value: "submitted", label: "Submitted" },
      { value: "updated", label: "Updated" },
    ],
    subOptionType: "toggle",
    subOptionLabel: "Form status",
  },
  {
    value: "invoice_status",
    label: "Invoice Created / Due / Paid / Canceled",
    entity: "payment",
    dbEvent: "invoice_status",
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
