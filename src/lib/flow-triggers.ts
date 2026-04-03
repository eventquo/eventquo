// Centralised flow-trigger catalogue
// Each trigger belongs to a category and optionally needs a dynamic param.

export interface TriggerDef {
  /** Stored value — e.g. "contact_created" */
  value: string;
  /** Human-readable label */
  label: string;
  /** Category for grouped UI */
  category: TriggerCategory;
  /** What entity type the trigger relates to (for back-fill logic) */
  entity: "contact" | "vendor" | "event" | "task" | "client_portal" | "form" | "payment" | "system";
  /** Exact DB enum value for flow_trigger_event */
  dbEvent: string;
  /** If set, the UI should show a dynamic picker of this type */
  dynamicParam?: DynamicParamType;
  /** Short helper text shown next to picker */
  dynamicLabel?: string;
}

export type TriggerCategory =
  | "contacts"
  | "vendors"
  | "events"
  | "tasks"
  | "client_portal"
  | "forms"
  | "payments"
  | "system";

export type DynamicParamType =
  | "date_field"
  | "tag"
  | "lead_type"
  | "pipeline_stage"
  | "staff_member"
  | "number_input"
  | "event_status"
  | "rsvp_status"
  | "form_select"
  | "payment_type"
  | "overdue_days"
  | "installment_days"
  | "expiry_days"
  | "todo_due"
  | "cron";

export const TRIGGER_CATEGORIES: { key: TriggerCategory; label: string }[] = [
  { key: "contacts", label: "Contacts & Leads" },
  { key: "vendors", label: "Vendors" },
  { key: "events", label: "Events & Projects" },
  { key: "tasks", label: "Tasks & To-Dos" },
  { key: "client_portal", label: "Client Portal & Engagement" },
  { key: "forms", label: "Forms, Agreements & Approvals" },
  { key: "payments", label: "Payments & Invoicing" },
  { key: "system", label: "System & Custom" },
];

export const FLOW_TRIGGERS: TriggerDef[] = [
  // ── Contacts & Leads ──
  { value: "contact_created", label: "Created", category: "contacts", entity: "contact" },
  { value: "contact_date_reached", label: "Date Reached", category: "contacts", entity: "contact", dynamicParam: "date_field", dynamicLabel: "Select date field" },
  { value: "contact_tag_added", label: "Has Tag Added", category: "contacts", entity: "contact", dynamicParam: "tag", dynamicLabel: "Select group or tag" },
  { value: "contact_type_changed", label: "Lead Type is Changed to", category: "contacts", entity: "contact", dynamicParam: "lead_type", dynamicLabel: "Select lead type" },
  { value: "contact_pipeline_changed", label: "Pipeline Stage is Changed to", category: "contacts", entity: "contact", dynamicParam: "pipeline_stage", dynamicLabel: "Select pipeline & stage" },
  { value: "contact_assigned", label: "Assigned to Team Member", category: "contacts", entity: "contact", dynamicParam: "staff_member", dynamicLabel: "Select staff member" },

  // ── Vendors ──
  { value: "vendor_created", label: "Created", category: "vendors", entity: "vendor" },
  { value: "vendor_tag_added", label: "Tag is Added", category: "vendors", entity: "vendor", dynamicParam: "tag", dynamicLabel: "Select group or tag" },
  { value: "vendor_review_submitted", label: "New Rating / Review Submitted", category: "vendors", entity: "vendor" },
  { value: "vendor_doc_expiring", label: "Compliance/Insurance Document Expiring", category: "vendors", entity: "vendor", dynamicParam: "expiry_days", dynamicLabel: "Days before expiration" },

  // ── Events & Projects ──
  { value: "event_created", label: "Is Created", category: "events", entity: "event" },
  { value: "event_days_before", label: "# of Days Before Event", category: "events", entity: "event", dynamicParam: "number_input", dynamicLabel: "Number of days" },
  { value: "event_days_after", label: "# of Days After Event", category: "events", entity: "event", dynamicParam: "number_input", dynamicLabel: "Number of days" },
  { value: "event_date_changed", label: "Event Date is Changed", category: "events", entity: "event" },
  { value: "event_status_changed", label: "Event Status Changed", category: "events", entity: "event", dynamicParam: "event_status", dynamicLabel: "Select status" },
  { value: "event_contact_added", label: "New Contact is Added to Event", category: "events", entity: "event" },
  { value: "event_vendor_added", label: "New Vendor is Added to Event", category: "events", entity: "event" },

  // ── Tasks & To-Dos ──
  { value: "todo_due_date", label: "Event To-Do Due Date", category: "tasks", entity: "task", dynamicParam: "todo_due", dynamicLabel: "Condition" },
  { value: "task_completed", label: "Task is Marked as Completed", category: "tasks", entity: "task" },
  { value: "task_assigned", label: "Task is Assigned to User", category: "tasks", entity: "task", dynamicParam: "staff_member", dynamicLabel: "Select staff member" },

  // ── Client Portal & Engagement ──
  { value: "client_message_received", label: "Client Message Received", category: "client_portal", entity: "client_portal" },
  { value: "guest_list_updated", label: "Guest List Updated by Client", category: "client_portal", entity: "client_portal" },
  { value: "rsvp_received", label: "New RSVP Received", category: "client_portal", entity: "client_portal", dynamicParam: "rsvp_status", dynamicLabel: "RSVP status" },
  { value: "seating_updated", label: "Seating Chart Updated", category: "client_portal", entity: "client_portal" },
  { value: "file_uploaded", label: "File / Image Uploaded to Portal by Client", category: "client_portal", entity: "client_portal" },

  // ── Forms, Agreements & Approvals ──
  { value: "form_submitted", label: "Form or Questionnaire Submitted", category: "forms", entity: "form", dynamicParam: "form_select", dynamicLabel: "Select form" },
  { value: "agreement_signed", label: "Agreement / Contract Signed", category: "forms", entity: "form" },
  { value: "proof_approved", label: "Client Approval Proof Set Approved", category: "forms", entity: "form" },
  { value: "proof_rejected", label: "Client Approval Proof Set Rejected / Revision Requested", category: "forms", entity: "form" },

  // ── Payments & Invoicing ──
  { value: "invoice_created", label: "Invoice Created", category: "payments", entity: "payment" },
  { value: "payment_received", label: "Payment Received", category: "payments", entity: "payment", dynamicParam: "payment_type", dynamicLabel: "Payment type" },
  { value: "invoice_overdue", label: "Invoice is Overdue", category: "payments", entity: "payment", dynamicParam: "overdue_days", dynamicLabel: "Days overdue" },
  { value: "installment_due", label: "Payment Plan Installment Due", category: "payments", entity: "payment", dynamicParam: "installment_days", dynamicLabel: "Days before" },

  // ── System & Custom ──
  { value: "webhook_received", label: "Incoming Webhook Received", category: "system", entity: "system" },
  { value: "scheduled_timer", label: "Scheduled Time / Recurring Timer", category: "system", entity: "system", dynamicParam: "cron", dynamicLabel: "Schedule" },
];

/** Get a trigger definition by its value */
export const getTriggerDef = (value: string): TriggerDef | undefined =>
  FLOW_TRIGGERS.find((t) => t.value === value);

/** Get triggers grouped by category */
export const getTriggersByCategory = (): { category: TriggerCategory; label: string; triggers: TriggerDef[] }[] =>
  TRIGGER_CATEGORIES.map((cat) => ({
    category: cat.key,
    label: cat.label,
    triggers: FLOW_TRIGGERS.filter((t) => t.category === cat.key),
  }));

/** Flat list for simple select UIs (e.g. MarketingAutomations) */
export const FLAT_TRIGGER_OPTIONS = FLOW_TRIGGERS.map((t) => ({
  value: t.value,
  label: `${TRIGGER_CATEGORIES.find((c) => c.key === t.category)?.label} — ${t.label}`,
}));
