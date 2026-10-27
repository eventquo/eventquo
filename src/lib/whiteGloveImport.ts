export type ImportKind = "contacts" | "events" | "companies";

/** Small RFC-4180 CSV parser (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

type Field = { key: string; label: string; aliases: string[] };
const contact: Field[] = [
  { key: "first_name", label: "First name", aliases: ["first name", "firstname", "first", "client first name", "given name"] },
  { key: "last_name", label: "Last name", aliases: ["last name", "lastname", "last", "surname", "client last name", "family name"] },
  { key: "full_name", label: "Full name", aliases: ["name", "full name", "client name", "client", "contact name", "client full name", "primary contact"] },
  { key: "email", label: "Email", aliases: ["email", "email address", "e-mail", "primary email", "client email"] },
  { key: "phone", label: "Phone", aliases: ["phone", "phone number", "mobile", "cell", "primary phone", "client phone"] },
  { key: "company_name", label: "Company", aliases: ["company", "company name", "business", "organization"] },
  { key: "address", label: "Address", aliases: ["address", "street address", "mailing address"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "comments", "description"] },
];
export const FIELDS: Record<ImportKind, Field[]> = {
  contacts: contact,
  events: [
    ...contact.filter((f) => f.key !== "notes"),
    { key: "event_name", label: "Event name", aliases: ["project name", "project", "event name", "event", "job name", "job", "title"] },
    { key: "event_date", label: "Event date", aliases: ["event date", "date", "project date", "wedding date", "start date", "job date"] },
    { key: "venue", label: "Venue / Location", aliases: ["venue", "location", "event location", "venue name"] },
    { key: "status", label: "Status", aliases: ["status", "stage", "pipeline stage", "project status"] },
    { key: "budget", label: "Budget / Total", aliases: ["budget", "total", "project total", "amount", "value", "price"] },
    { key: "event_notes", label: "Notes", aliases: ["notes", "project notes", "description", "comments"] },
  ],
  companies: [
    { key: "name", label: "Company name", aliases: ["company", "company name", "vendor", "vendor name", "business", "name"] },
    { key: "category", label: "Category", aliases: ["category", "type", "service", "vendor type"] },
    { key: "email", label: "Email", aliases: ["email", "email address", "e-mail"] },
    { key: "phone", label: "Phone", aliases: ["phone", "phone number", "mobile"] },
    { key: "website", label: "Website", aliases: ["website", "url", "web", "site"] },
    { key: "address", label: "Address", aliases: ["address", "location"] },
    { key: "notes", label: "Notes", aliases: ["notes", "comments", "description"] },
  ],
};

const norm = (s: string) => s.toLowerCase().replace(/[_\-]+/g, " ").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

/** Match foreign CRM headers (HoneyBook, Dubsado, spreadsheets) to EventQuo fields. */
export function autoMap(headers: string[], kind: ImportKind): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  for (const f of FIELDS[kind]) {
    const exact = headers.find((h) => !used.has(h) && f.aliases.includes(norm(h)));
    const loose = exact || headers.find((h) => !used.has(h) && f.aliases.some((a) => a.length > 3 && norm(h).includes(a)));
    if (loose) { out[f.key] = loose; used.add(loose); }
  }
  // If we have first+last, don't also use a generic "name" column
  if (out.first_name && out.full_name) delete out.full_name;
  return out;
}
