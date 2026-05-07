import { useEffect, useState } from "react";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkles, Copy, Download, Plug, Power, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import LiveProgressFeed from "@/components/admin/migration/LiveProgressFeed";
import ReviewApproveTable from "@/components/admin/migration/ReviewApproveTable";
import TestModePanel from "@/components/admin/migration/TestModePanel";

type MigrationRun = {
  id: string;
  org_id: string;
  source: string;
  status: string;
  connection_token: string;
  total_scraped: number;
  total_imported: number;
  last_heartbeat_at: string;
  started_at: string;
};

const SOURCES = [
  { value: "honeybook", label: "HoneyBook" },
  { value: "dubsado", label: "Dubsado" },
  { value: "aisle_planner", label: "Aisle Planner" },
  { value: "17hats", label: "17hats" },
  { value: "other", label: "Other" },
];

export default function AdminMigrationDashboard() {
  const extensionZipPath = "/eventquo-migrator-1.0.1.zip";
  const { orgId } = useOrgId();
  const { user, role } = useAuth();
  const [activeRun, setActiveRun] = useState<MigrationRun | null>(null);
  const [source, setSource] = useState("honeybook");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [isOnline, setIsOnline] = useState(false);

  // Load active run
  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const { data } = await supabase
        .from("migration_runs")
        .select("*")
        .eq("org_id", orgId)
        .eq("status", "active")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      setActiveRun(data as MigrationRun | null);
      setLoading(false);
    })();
  }, [orgId]);

  // Subscribe to run updates (heartbeat & counters)
  useEffect(() => {
    if (!activeRun) return;
    const channel = supabase
      .channel(`run-${activeRun.id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "migration_runs", filter: `id=eq.${activeRun.id}` },
        (payload) => setActiveRun(payload.new as MigrationRun),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeRun?.id]);

  // Compute online status from heartbeat
  useEffect(() => {
    if (!activeRun) {
      setIsOnline(false);
      return;
    }
    const tick = () => {
      const last = new Date(activeRun.last_heartbeat_at).getTime();
      setIsOnline(Date.now() - last < 30_000);
    };
    tick();
    const t = setInterval(tick, 5_000);
    return () => clearInterval(t);
  }, [activeRun?.last_heartbeat_at, activeRun]);

  const handleStart = async () => {
    if (!orgId || !user) return;
    setCreating(true);
    const { data, error } = await supabase
      .from("migration_runs")
      .insert({ org_id: orgId, user_id: user.id, source })
      .select("*")
      .single();
    setCreating(false);
    if (error) {
      toast.error("Failed to start migration");
      return;
    }
    setActiveRun(data as MigrationRun);
    toast.success("Migration session started");
  };

  const handleDisconnect = async () => {
    if (!activeRun) return;
    await supabase
      .from("migration_runs")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", activeRun.id);
    setActiveRun(null);
    toast.success("Disconnected");
  };

  const copyToken = () => {
    if (!activeRun) return;
    navigator.clipboard.writeText(activeRun.connection_token);
    toast.success("Token copied");
  };

  const downloadExtension = () => {
    fetch(`${extensionZipPath}?t=1.0.1`)
      .then((res) => {
        if (!res.ok) throw new Error(`Download failed: ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "eventquo-migrator-1.0.1.zip";
        a.click();
        URL.revokeObjectURL(a.href);
      })
      .catch((err) => toast.error(err.message));
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <Helmet>
        <title>CRM Migration | EventQuo Admin</title>
        <meta
          name="description"
          content="Auto-pilot CRM migration: import contacts, events and invoices from competing CRMs into EventQuo."
        />
      </Helmet>

      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-purple-600/15 via-blue-600/10 to-background p-6 backdrop-blur">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-purple-500" />
              <h1 className="text-2xl font-bold tracking-tight">CRM Migration</h1>
              <Badge className="bg-gradient-to-r from-purple-600 to-blue-600 text-white">BETA</Badge>
            </div>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Auto-pilot import from HoneyBook, Dubsado, Aisle Planner & more. Install the browser
              extension, connect, and let it walk through your old CRM page-by-page.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1.5 text-sm">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                isOnline ? "bg-emerald-500 shadow-[0_0_0_4px_hsl(var(--background)),0_0_0_6px_rgb(16_185_129/.4)]" : "bg-muted-foreground/40"
              }`}
            />
            <span className="font-medium">{isOnline ? "Extension Connected" : "Disconnected"}</span>
          </div>
        </div>
      </div>

      {!activeRun ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plug className="h-5 w-5" /> Start a migration
            </CardTitle>
            <CardDescription>
              Pick the CRM you're moving from. We'll generate a one-time connection token and walk you
              through installing the browser extension.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:max-w-xs">
              <Label htmlFor="source">Source CRM</Label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger id="source">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleStart} disabled={creating || loading}>
              <Play className="mr-2 h-4 w-4" />
              {creating ? "Starting…" : "Generate Connection Token"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Connection card */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>Active session</CardTitle>
                  <CardDescription>
                    Source:{" "}
                    <span className="font-medium capitalize">{activeRun.source.replace("_", " ")}</span>
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={handleDisconnect}>
                  <Power className="mr-2 h-4 w-4" /> End session
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Token */}
              <div className="space-y-2">
                <Label>Connection token</Label>
                <div className="flex gap-2">
                  <Input value={activeRun.connection_token} readOnly className="font-mono text-xs" />
                  <Button variant="outline" size="icon" onClick={copyToken}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Paste this into the EventQuo Migrator extension popup to authorize it.
                </p>
              </div>

              {/* Install steps */}
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                <div className="flex items-center gap-2 font-medium">
                  <Download className="h-4 w-4" /> Install the browser extension
                </div>
                <ol className="ml-5 list-decimal space-y-1 text-sm text-muted-foreground">
                  <li>Click the button below to download the v1.0.1 ZIP.</li>
                  <li>Unzip the file somewhere you'll remember.</li>
                  <li>
                    Open <code className="rounded bg-background px-1">chrome://extensions</code> in
                    Chrome (or Edge / Brave / Arc).
                  </li>
                  <li>
                    Toggle <strong>Developer mode</strong> on, then click <strong>Load unpacked</strong>{" "}
                    and pick the unzipped folder.
                  </li>
                  <li>Open the extension popup, paste your connection token, and click Connect.</li>
                  <li>Navigate to your old CRM's contact list and hit "Start Migration".</li>
                </ol>
                <Button onClick={downloadExtension} variant="default">
                  <Download className="mr-2 h-4 w-4" /> Download Extension 1.0.1
                </Button>
              </div>

              {/* Counters */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Scraped" value={activeRun.total_scraped} />
                <Stat label="Imported" value={activeRun.total_imported} />
                <Stat
                  label="Pending"
                  value={Math.max(0, activeRun.total_scraped - activeRun.total_imported)}
                />
                <Stat
                  label="Last heartbeat"
                  value={isOnline ? "live" : "—"}
                  small
                />
              </div>
            </CardContent>
          </Card>

          {/* Test Mode (super admin only) */}
          {role === "super_admin" && (
            <TestModePanel connectionToken={activeRun.connection_token} />
          )}

          {/* Live feed */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-5 w-5" /> Live progress feed
              </CardTitle>
              <CardDescription>Real-time updates as the extension scrapes records.</CardDescription>
            </CardHeader>
            <CardContent>
              <LiveProgressFeed runId={activeRun.id} />
            </CardContent>
          </Card>

          {/* Review & Approve */}
          <ReviewApproveTable runId={activeRun.id} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, small }: { label: string; value: number | string; small?: boolean }) {
  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-1 font-semibold ${small ? "text-base" : "text-2xl"}`}>{value}</div>
    </div>
  );
}
