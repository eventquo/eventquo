import { Helmet } from "react-helmet-async";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";

/**
 * Static fake-CRM page that the EventQuo Migrator browser extension can scrape.
 * Mimics common DOM patterns from HoneyBook / Dubsado-style CRMs so we can
 * validate the extension's scrapers end-to-end without needing a real account.
 */
export default function MigrationTestFixtures() {
  const { role, loading } = useAuth();
  if (loading) return null;
  if (role !== "super_admin" && role !== "admin") {
    return <Navigate to="/admin" replace />;
  }

  return (
    <div className="min-h-screen bg-background p-6 md:p-10">
      <Helmet>
        <title>Migration Test Fixtures | EventQuo</title>
        <meta name="robots" content="noindex,nofollow" />
      </Helmet>

      <div className="mx-auto max-w-5xl space-y-10">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold">Mock CRM — Migration Test Fixtures</h1>
          <p className="text-sm text-muted-foreground">
            This page renders fake CRM data (contacts, events, guests, seating) using the same DOM
            patterns the EventQuo Migrator extension looks for. Open this in a tab next to your
            extension popup to test scraping end-to-end.
          </p>
        </header>

        {/* Contacts */}
        <section data-eventquo-section="contacts">
          <h2 className="mb-3 text-lg font-semibold">Contacts</h2>
          <table className="w-full border-collapse text-sm" data-table="contacts">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-2">First Name</th>
                <th className="p-2">Last Name</th>
                <th className="p-2">Email</th>
                <th className="p-2">Phone</th>
                <th className="p-2">Tags</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_CONTACTS.map((c, i) => (
                <tr key={i} className="border-b" data-row="contact" data-id={`contact-${i}`}>
                  <td className="p-2" data-field="first_name">{c.first}</td>
                  <td className="p-2" data-field="last_name">{c.last}</td>
                  <td className="p-2" data-field="email">{c.email}</td>
                  <td className="p-2" data-field="phone">{c.phone}</td>
                  <td className="p-2" data-field="tags">{c.tags.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Events */}
        <section data-eventquo-section="events">
          <h2 className="mb-3 text-lg font-semibold">Events / Projects</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {SAMPLE_EVENTS.map((ev, i) => (
              <article
                key={i}
                className="rounded-lg border p-4"
                data-row="event"
                data-id={`event-${i}`}
              >
                <h3 className="font-semibold" data-field="name">{ev.name}</h3>
                <dl className="mt-2 grid grid-cols-2 gap-y-1 text-xs text-muted-foreground">
                  <dt>Date</dt>
                  <dd data-field="event_date">{ev.date}</dd>
                  <dt>Venue</dt>
                  <dd data-field="venue">{ev.venue}</dd>
                  <dt>Destination</dt>
                  <dd data-field="destination">{ev.destination}</dd>
                  <dt>Status</dt>
                  <dd data-field="status">{ev.status}</dd>
                  <dt>Package</dt>
                  <dd data-field="package_type">{ev.pkg}</dd>
                  <dt>Budget</dt>
                  <dd data-field="budget">{ev.budget}</dd>
                  <dt>Client</dt>
                  <dd data-field="client_name">{ev.client}</dd>
                  <dt>Email</dt>
                  <dd data-field="client_email">{ev.email}</dd>
                </dl>
              </article>
            ))}
          </div>
        </section>

        {/* Guests */}
        <section data-eventquo-section="guests">
          <h2 className="mb-3 text-lg font-semibold">Guest List</h2>
          <table className="w-full border-collapse text-sm" data-table="guests">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="p-2">Name</th>
                <th className="p-2">Email</th>
                <th className="p-2">Category</th>
                <th className="p-2">RSVP</th>
                <th className="p-2">Table</th>
              </tr>
            </thead>
            <tbody>
              {SAMPLE_GUESTS.map((g, i) => (
                <tr key={i} className="border-b" data-row="guest" data-id={`guest-${i}`}>
                  <td className="p-2" data-field="name">{g.name}</td>
                  <td className="p-2" data-field="email">{g.email}</td>
                  <td className="p-2" data-field="category">{g.category}</td>
                  <td className="p-2" data-field="status">{g.status}</td>
                  <td className="p-2" data-field="table_name">{g.table}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Seating canvas */}
        <section data-eventquo-section="floor_plan">
          <h2 className="mb-3 text-lg font-semibold">Reception Seating</h2>
          <div
            className="relative h-[400px] w-full rounded-lg border bg-muted/20"
            data-floor-plan="reception"
            data-name="Reception Floor Plan"
            data-width="1200"
            data-height="800"
          >
            {SAMPLE_TABLES.map((t, i) => (
              <div
                key={i}
                className="absolute flex h-16 w-16 items-center justify-center rounded-full border bg-background text-xs font-medium shadow-sm"
                style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%` }}
                data-row="floor_plan_table"
                data-label={t.label}
                data-shape={t.shape}
                data-seats={t.seats}
                data-x={t.x}
                data-y={t.y}
              >
                {t.label}
              </div>
            ))}
          </div>
        </section>

        <footer className="pt-6 text-xs text-muted-foreground">
          All data on this page is fabricated for testing. Records are tagged with the prefix
          <code className="mx-1 rounded bg-muted px-1">[TEST-FIXTURE]</code>.
        </footer>
      </div>
    </div>
  );
}

/* ── Sample data ─────────────────────────────────────── */

const SAMPLE_CONTACTS = [
  { first: "[TEST-FIXTURE] Avery", last: "Hart", email: "avery.hart@example.com", phone: "+14165550101", tags: ["lead", "wedding"] },
  { first: "[TEST-FIXTURE] Jordan", last: "Brooks", email: "jordan.brooks@example.com", phone: "+14165550102", tags: ["booked"] },
  { first: "[TEST-FIXTURE] Taylor", last: "Lane", email: "taylor.lane@example.com", phone: "+14165550103", tags: ["corporate"] },
  { first: "[TEST-FIXTURE] Riley", last: "Ward", email: "riley.ward@example.com", phone: "+14165550104", tags: ["lead"] },
  { first: "[TEST-FIXTURE] Cameron", last: "Reed", email: "cameron.reed@example.com", phone: "+14165550105", tags: ["vip"] },
];

const SAMPLE_EVENTS = [
  { name: "[TEST-FIXTURE] Hart Wedding", date: "2026-08-15", venue: "The Grand Ballroom", destination: "Toronto", status: "booked", pkg: "Signature", budget: "45000", client: "Avery Hart", email: "avery.hart@example.com" },
  { name: "[TEST-FIXTURE] Brooks Engagement", date: "2026-06-02", venue: "Sunset Vineyard", destination: "Niagara", status: "lead", pkg: "Essentials", budget: "12000", client: "Jordan Brooks", email: "jordan.brooks@example.com" },
  { name: "[TEST-FIXTURE] Lane Corporate Gala", date: "2026-11-20", venue: "Harbor House", destination: "Vancouver", status: "complete", pkg: "Premier", budget: "78000", client: "Taylor Lane", email: "taylor.lane@example.com" },
  { name: "[TEST-FIXTURE] Ward 50th Birthday", date: "2026-04-09", venue: "Riverstone Manor", destination: "Toronto", status: "booked", pkg: "Custom", budget: "22000", client: "Riley Ward", email: "riley.ward@example.com" },
];

const SAMPLE_GUESTS = [
  { name: "[TEST-FIXTURE] Pat Morgan", email: "pat.morgan@example.com", category: "family", status: "confirmed", table: "Table 1" },
  { name: "[TEST-FIXTURE] Sam Quinn", email: "sam.quinn@example.com", category: "friends", status: "pending", table: "Table 2" },
  { name: "[TEST-FIXTURE] Alex Stone", email: "alex.stone@example.com", category: "vip", status: "confirmed", table: "Table 1" },
  { name: "[TEST-FIXTURE] Chris Vega", email: "chris.vega@example.com", category: "friends", status: "declined", table: "" },
  { name: "[TEST-FIXTURE] Dana Knox", email: "dana.knox@example.com", category: "family", status: "confirmed", table: "Table 3" },
  { name: "[TEST-FIXTURE] Robin Pierce", email: "robin.pierce@example.com", category: "vendor", status: "confirmed", table: "Table 4" },
];

const SAMPLE_TABLES = [
  { label: "T1", shape: "round", seats: 8, x: 0.1, y: 0.15 },
  { label: "T2", shape: "round", seats: 8, x: 0.35, y: 0.15 },
  { label: "T3", shape: "round", seats: 8, x: 0.6, y: 0.15 },
  { label: "T4", shape: "round", seats: 8, x: 0.85, y: 0.15 },
  { label: "T5", shape: "rectangle", seats: 10, x: 0.1, y: 0.5 },
  { label: "T6", shape: "rectangle", seats: 10, x: 0.4, y: 0.5 },
  { label: "T7", shape: "rectangle", seats: 10, x: 0.7, y: 0.5 },
  { label: "T8", shape: "round", seats: 6, x: 0.25, y: 0.8 },
  { label: "T9", shape: "round", seats: 6, x: 0.55, y: 0.8 },
];
