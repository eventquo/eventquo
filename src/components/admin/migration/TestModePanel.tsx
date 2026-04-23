import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { FlaskConical, Send, ChevronDown, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

type EntityType = "contact" | "event" | "guest" | "floor_plan" | "task_template";

const ENTITY_OPTIONS: { value: EntityType; label: string }[] = [
  { value: "contact", label: "Contacts" },
  { value: "event", label: "Events" },
  { value: "guest", label: "Guests" },
  { value: "floor_plan", label: "Floor Plans" },
  { value: "task_template", label: "Task Templates" },
];

const FIRST_NAMES = ["Avery", "Jordan", "Taylor", "Riley", "Cameron", "Morgan", "Skyler", "Quinn", "Reese", "Hayden", "Emerson", "Parker", "Sawyer", "Logan", "Rowan"];
const LAST_NAMES = ["Hart", "Brooks", "Lane", "Ward", "Reed", "Cole", "Bishop", "Foster", "Hayes", "Wells", "Pierce", "Knox", "Vega", "Stone", "Quinn"];
const VENUES = ["The Grand Ballroom", "Sunset Vineyard", "Harbor House", "Riverstone Manor", "The Glasshouse", "Old Mill Estate", "Aurora Loft", "Cedar Pavilion"];
const CITIES = ["Toronto", "Vancouver", "Austin", "Brooklyn", "Seattle", "Miami", "Chicago", "Portland"];
const STATUSES = ["lead", "booked", "complete"];
const PACKAGES = ["Essentials", "Signature", "Premier", "Custom"];
const CATEGORIES = ["family", "friends", "vip", "vendor", "general"];
const RSVP = ["confirmed", "pending", "declined"];

const rand = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const randInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;
const futureDate = (daysAhead = 365) => {
  const d = new Date();
  d.setDate(d.getDate() + randInt(7, daysAhead));
  return d.toISOString().slice(0, 10);
};

function generate(entity: EntityType, count: number): Record<string, any>[] {
  const out: Record<string, any>[] = [];
  for (let i = 0; i < count; i++) {
    const first = rand(FIRST_NAMES);
    const last = rand(LAST_NAMES);
    const fullName = `${first} ${last}`;
    const email = `${first.toLowerCase()}.${last.toLowerCase()}+test${Date.now()}${i}@example.com`;
    switch (entity) {
      case "contact":
        out.push({
          "First Name": `[TEST] ${first}`,
          "Last Name": last,
          Email: email,
          Phone: `+1${randInt(2000000000, 9999999999)}`,
          Notes: "Imported via Test Mode",
          Tags: ["imported", "test-batch"],
        });
        break;
      case "event": {
        const eventName = `[TEST] ${fullName} ${rand(["Wedding", "Engagement", "Corporate Gala", "Birthday"])}`;
        out.push({
          "Event Name": eventName,
          Date: futureDate(),
          Venue: rand(VENUES),
          Destination: rand(CITIES),
          Status: rand(STATUSES),
          Package: rand(PACKAGES),
          Budget: randInt(5000, 80000),
          "Client Name": fullName,
          "Client Email": email,
          Notes: "Auto-generated test event",
        });
        break;
      }
      case "guest":
        out.push({
          "Event Name": `[TEST] Sample Wedding ${new Date().getFullYear()}`,
          "Event Date": futureDate(),
          Name: `[TEST] ${fullName}`,
          Email: email,
          Category: rand(CATEGORIES),
          Status: rand(RSVP),
          "Plus One": Math.random() > 0.5,
          "Plus One Name": Math.random() > 0.5 ? `${rand(FIRST_NAMES)} ${last}` : "",
          Table: `Table ${randInt(1, 20)}`,
          Notes: "Test guest",
        });
        break;
      case "floor_plan": {
        const tableCount = randInt(6, 14);
        const tables = Array.from({ length: tableCount }, (_, t) => ({
          label: `Table ${t + 1}`,
          shape: rand(["round", "rectangle", "square"]),
          seats: rand([6, 8, 10]),
          x: Math.random(),
          y: Math.random(),
          assignments: [],
        }));
        out.push({
          "Event Name": `[TEST] Sample Wedding ${new Date().getFullYear()}`,
          "Event Date": futureDate(),
          Name: `[TEST] Reception Floor Plan ${i + 1}`,
          Width: 1200,
          Height: 800,
          Tables: tables,
        });
        break;
      }
      case "task_template": {
        const items = Array.from({ length: randInt(5, 10) }, (_, t) => ({
          title: `[TEST] ${rand(["Confirm vendor", "Send invites", "Final headcount", "Review playlist", "Order signage", "Tasting", "Walkthrough", "Send timeline"])}`,
          description: "Auto-generated checklist item",
          assignee_label: rand(["Planner", "Coordinator", "Client"]),
          days_before_event: randInt(7, 180),
          priority: rand(["low", "medium", "high"]),
          category: rand(["logistics", "design", "vendors", "guests"]),
        }));
        out.push({
          Name: `[TEST] Sample Checklist ${i + 1}`,
          Items: items,
        });
        break;
      }
    }
  }
  return out;
}

export default function TestModePanel({ connectionToken }: { connectionToken: string }) {
  const [entityType, setEntityType] = useState<EntityType>("contact");
  const [count, setCount] = useState(10);
  const [sending, setSending] = useState(false);

  const sample = useMemo(() => generate(entityType, 1)[0], [entityType]);

  const curlSnippet = useMemo(() => {
    const body = JSON.stringify(
      { connection_token: connectionToken, entity_type: entityType, records: [sample] },
      null,
      2,
    );
    return `curl -X POST '${SUPABASE_URL}/functions/v1/migrate-data' \\
  -H 'Content-Type: application/json' \\
  -d '${body.replace(/'/g, "'\\''")}'`;
  }, [connectionToken, entityType, sample]);

  const send = async () => {
    if (!connectionToken) {
      toast.error("No active session");
      return;
    }
    const safeCount = Math.max(1, Math.min(100, count));
    setSending(true);
    try {
      const records = generate(entityType, safeCount);
      const res = await fetch(`${SUPABASE_URL}/functions/v1/migrate-data`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          connection_token: connectionToken,
          entity_type: entityType,
          records,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      toast.success(`Sent ${json.inserted ?? safeCount} test ${entityType} records`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to send sample batch");
    } finally {
      setSending(false);
    }
  };

  const copyCurl = () => {
    navigator.clipboard.writeText(curlSnippet);
    toast.success("cURL command copied");
  };

  return (
    <Card className="border-dashed border-purple-500/40 bg-gradient-to-br from-purple-500/5 via-background to-background">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-purple-500" />
              Test Mode
              <Badge variant="outline" className="border-purple-500/40 text-purple-600 dark:text-purple-400">
                Super Admin
              </Badge>
            </CardTitle>
            <CardDescription>
              Send synthetic records straight into the migration pipeline — no extension or external CRM
              required. All records are tagged <code className="rounded bg-muted px-1">[TEST]</code> for
              easy cleanup.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="test-entity">Entity type</Label>
            <Select value={entityType} onValueChange={(v) => setEntityType(v as EntityType)}>
              <SelectTrigger id="test-entity">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ENTITY_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="test-count">Count</Label>
            <Input
              id="test-count"
              type="number"
              min={1}
              max={100}
              value={count}
              onChange={(e) => setCount(parseInt(e.target.value || "1", 10))}
            />
          </div>
          <Button onClick={send} disabled={sending}>
            {sending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Send className="mr-2 h-4 w-4" />
            )}
            Send Sample Batch
          </Button>
        </div>

        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="text-xs">
              <ChevronDown className="mr-1 h-3.5 w-3.5" />
              Developer: cURL snippet
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 space-y-2">
            <pre className="max-h-64 overflow-auto rounded-lg border bg-muted/40 p-3 text-[11px] leading-relaxed">
              <code>{curlSnippet}</code>
            </pre>
            <Button variant="outline" size="sm" onClick={copyCurl}>
              <Copy className="mr-2 h-3.5 w-3.5" /> Copy cURL
            </Button>
          </CollapsibleContent>
        </Collapsible>

        <p className="text-xs text-muted-foreground">
          Tip: also visit{" "}
          <code className="rounded bg-muted px-1">/admin/migration-test-fixtures</code> in another tab
          to test the browser extension's DOM scraping against a fake CRM page.
        </p>
      </CardContent>
    </Card>
  );
}
