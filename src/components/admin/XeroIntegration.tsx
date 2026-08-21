import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  AlertTriangle, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Loader2, RefreshCw, Unplug,
} from "lucide-react";
import xeroLogo from "@/assets/logos/xero-logo.png";

interface Connection {
  tenant_id: string | null;
  tenant_name: string | null;
  base_currency: string | null;
  available_tenants: { tenantId: string; tenantName: string }[];
  sync_mode: string;
  push_expenses: boolean;
  status: string;
  last_error: string | null;
  last_sync_at: string | null;
  connected_email: string | null;
}

interface XeroAccount {
  id: string;
  kind: string;
  code: string | null;
  name: string;
  account_type: string | null;
  tax_type: string | null;
}

const MAPPING_TYPES = {
  revenue: "Revenue account",
  tax: "Default sales tax",
  payment_account: "Bank / clearing account",
} as const;

const XeroIntegration = () => {
  const { orgId } = useOrgId();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [conn, setConn] = useState<Connection | null>(null);
  const [accounts, setAccounts] = useState<XeroAccount[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);

  const loadStatus = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke("xero-manage", { body: { action: "status" } });
    if (error) {
      setConn(null);
    } else {
      setConn(data?.connection ?? null);
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!orgId) return;
    const [acc, map, cats, pend, log] = await Promise.all([
      supabase.from("org_xero_accounts").select("*").eq("org_id", orgId).order("name"),
      supabase.from("org_xero_mappings").select("mapping_type, local_id, xero_value").eq("org_id", orgId),
      supabase.from("expense_categories").select("id, name").eq("org_id", orgId).order("sort_order"),
      supabase.from("xero_pending_syncs").select("*").eq("org_id", orgId).eq("status", "pending").order("created_at", { ascending: false }),
      supabase.from("xero_sync_log").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(30),
    ]);
    setAccounts((acc.data as XeroAccount[]) || []);
    setMappings(Object.fromEntries((map.data || []).map((m: any) => [`${m.mapping_type}:${m.local_id}`, m.xero_value])));
    setCategories(cats.data || []);
    setPending(pend.data || []);
    setLogs(log.data || []);
  }, [orgId]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadStatus();
      await loadData();
      setLoading(false);
    })();
  }, [loadStatus, loadData]);

  const revenueAccounts = useMemo(
    () => accounts.filter((a) => a.kind === "account" && ["REVENUE", "SALES", "OTHERINCOME"].includes(a.account_type || "")),
    [accounts],
  );
  const expenseAccounts = useMemo(
    () => accounts.filter((a) => a.kind === "account" && ["EXPENSE", "DIRECTCOSTS", "OVERHEADS"].includes(a.account_type || "")),
    [accounts],
  );
  const bankAccounts = useMemo(
    () => accounts.filter((a) => a.kind === "account" && ["BANK", "CURRENT", "CURRLIAB"].includes(a.account_type || "")),
    [accounts],
  );
  const taxRates = useMemo(() => accounts.filter((a) => a.kind === "tax_rate"), [accounts]);

  const connect = async () => {
    setBusy("connect");
    const { data, error } = await supabase.functions.invoke("xero-oauth-start", { body: {} });
    setBusy(null);
    if (error || !data?.url) {
      let message = data?.error || "Could not start the Xero connection.";
      try {
        const raw = await (error as any)?.context?.text?.();
        if (raw) message = JSON.parse(raw)?.error || raw;
      } catch { /* keep fallback message */ }
      toast.error(message);
      return;
    }
    window.location.href = data.url;
  };


  const manage = async (body: Record<string, unknown>, successMessage: string) => {
    setBusy(String(body.action));
    const { data, error } = await supabase.functions.invoke("xero-manage", { body });
    setBusy(null);
    if (error || data?.error) {
      toast.error(data?.error || "Something went wrong.");
      return;
    }
    toast.success(successMessage);
    await loadStatus();
  };

  const runSync = async (fn: "xero-sync-pull" | "xero-sync-push", body: Record<string, unknown>, label: string) => {
    setBusy(label);
    const { data, error } = await supabase.functions.invoke(fn, { body });
    setBusy(null);
    if (error || data?.error) {
      toast.error(data?.error || "Sync failed.");
    } else {
      toast.success(`${label} complete.`);
    }
    await loadStatus();
    await loadData();
  };

  const saveMapping = async (mappingType: string, localId: string, xeroValue: string, localLabel?: string) => {
    if (!orgId) return;
    setMappings((prev) => ({ ...prev, [`${mappingType}:${localId}`]: xeroValue }));
    const { error } = await supabase.from("org_xero_mappings").upsert(
      { org_id: orgId, mapping_type: mappingType, local_id: localId, xero_value: xeroValue, local_label: localLabel ?? null },
      { onConflict: "org_id,mapping_type,local_id" },
    );
    if (error) toast.error("Could not save that mapping.");
  };

  const decidePending = async (id: string, approve: boolean) => {
    const { error } = await supabase
      .from("xero_pending_syncs")
      .update({ status: approve ? "approved" : "rejected", approved_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toast.error("Could not update that item.");
    if (approve) await supabase.functions.invoke("xero-sync-push", { body: {} });
    toast.success(approve ? "Sent to Xero." : "Item dismissed.");
    await loadData();
  };

  if (loading) {
    return <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" /></div>;
  }

  const connected = !!conn;

  return (
    <div>
      <div className="flex items-start gap-3 mb-4">
        <img src={xeroLogo} alt="Xero" width={40} height={40} className="h-10 w-10 rounded-lg" loading="lazy" />
        <div>
          <h2 className="text-lg font-semibold">Xero</h2>
          <p className="text-sm text-muted-foreground">
            Sync invoices, payments, clients and expenses between EventQuo and your Xero accounting file.
          </p>
        </div>
      </div>

      {!connected ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connect your Xero organisation</CardTitle>
            <CardDescription>
              You'll be sent to Xero to approve access. Nothing syncs until you map your accounts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={connect} disabled={busy === "connect"}>
              {busy === "connect" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Connect to Xero
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="connection">
          <TabsList className="mb-4">
            <TabsTrigger value="connection">Connection</TabsTrigger>
            <TabsTrigger value="mapping">Account mapping</TabsTrigger>
            <TabsTrigger value="approvals">
              Approvals{pending.length > 0 && <Badge variant="secondary" className="ml-2">{pending.length}</Badge>}
            </TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="connection" className="space-y-4">
            {conn?.status === "reconnect_required" && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <AlertTriangle className="w-4 h-4 mt-0.5 text-destructive shrink-0" />
                <div>
                  <p className="font-medium">Xero needs to be reconnected</p>
                  <p className="text-muted-foreground">{conn.last_error}</p>
                  <Button size="sm" className="mt-2" onClick={connect}>Reconnect</Button>
                </div>
              </div>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  {conn?.tenant_name || "Xero connected"}
                </CardTitle>
                <CardDescription>
                  {conn?.connected_email ? `Authorised by ${conn.connected_email}. ` : ""}
                  {conn?.base_currency ? `Base currency ${conn.base_currency}. ` : ""}
                  {conn?.last_sync_at ? `Last sync ${new Date(conn.last_sync_at).toLocaleString()}.` : "Not synced yet."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {(conn?.available_tenants?.length ?? 0) > 1 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs">Xero organisation</Label>
                    <Select
                      value={conn?.tenant_id ?? undefined}
                      onValueChange={(v) => manage({ action: "set_tenant", tenant_id: v }, "Organisation updated.")}
                    >
                      <SelectTrigger className="max-w-sm text-base sm:text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {conn!.available_tenants.map((t) => (
                          <SelectItem key={t.tenantId} value={t.tenantId}>{t.tenantName}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label className="text-xs">Sync mode</Label>
                  <Select
                    value={conn?.sync_mode}
                    onValueChange={(v) => manage({ action: "set_settings", sync_mode: v }, "Sync mode updated.")}
                  >
                    <SelectTrigger className="max-w-sm text-base sm:text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Automatic — send invoices and payments to Xero as they happen</SelectItem>
                      <SelectItem value="approval">Automatic with approval — queue them for your review first</SelectItem>
                      <SelectItem value="manual">Manual only — sync when I click the button</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between max-w-sm rounded-lg border p-3">
                  <div>
                    <Label className="text-sm">Push EventQuo expenses to Xero</Label>
                    <p className="text-xs text-muted-foreground">Creates a supplier bill for each expense you log.</p>
                  </div>
                  <Switch
                    checked={!!conn?.push_expenses}
                    onCheckedChange={(v) => manage({ action: "set_settings", push_expenses: v }, "Setting saved.")}
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="outline" size="sm" disabled={!!busy}
                    onClick={() => runSync("xero-sync-push", {}, "Push to Xero")}>
                    {busy === "Push to Xero" ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ArrowUpFromLine className="w-4 h-4 mr-1.5" />}
                    Push queued items
                  </Button>
                  <Button variant="outline" size="sm" disabled={!!busy}
                    onClick={() => runSync("xero-sync-pull", { scope: "all" }, "Pull from Xero")}>
                    {busy === "Pull from Xero" ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ArrowDownToLine className="w-4 h-4 mr-1.5" />}
                    Pull bills & statuses
                  </Button>
                  <Button variant="outline" size="sm" disabled={!!busy}
                    onClick={() => runSync("xero-sync-pull", { scope: "reference" }, "Refresh accounts")}>
                    {busy === "Refresh accounts" ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1.5" />}
                    Refresh account list
                  </Button>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                        <Unplug className="w-4 h-4 mr-1.5" /> Disconnect
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Disconnect Xero?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Syncing stops immediately. Records already in Xero stay there, and your mappings are kept
                          in case you reconnect later.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => manage({ action: "disconnect" }, "Xero disconnected.")}>
                          Disconnect
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="mapping" className="space-y-4">
            {accounts.length === 0 && (
              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                No Xero accounts loaded yet. Use “Refresh account list” on the Connection tab.
              </div>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Sales &amp; payments</CardTitle>
                <CardDescription>Where invoices and received payments land in your chart of accounts.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {([
                  ["revenue", revenueAccounts],
                  ["payment_account", bankAccounts],
                ] as const).map(([type, list]) => (
                  <div key={type} className="space-y-1.5">
                    <Label className="text-xs">{MAPPING_TYPES[type]}</Label>
                    <Select
                      value={mappings[`${type}:default`] ?? undefined}
                      onValueChange={(v) => saveMapping(type, "default", v)}
                    >
                      <SelectTrigger className="max-w-md text-base sm:text-sm">
                        <SelectValue placeholder="Select a Xero account" />
                      </SelectTrigger>
                      <SelectContent>
                        {list.map((a) => (
                          <SelectItem key={a.id} value={a.code || a.name}>
                            {a.code ? `${a.code} — ` : ""}{a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}

                <div className="space-y-1.5">
                  <Label className="text-xs">{MAPPING_TYPES.tax}</Label>
                  <Select
                    value={mappings["tax:default"] ?? undefined}
                    onValueChange={(v) => saveMapping("tax", "default", v)}
                  >
                    <SelectTrigger className="max-w-md text-base sm:text-sm">
                      <SelectValue placeholder="Select a Xero tax rate" />
                    </SelectTrigger>
                    <SelectContent>
                      {taxRates.map((t) => (
                        <SelectItem key={t.id} value={t.tax_type || t.name}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Expense categories</CardTitle>
                <CardDescription>
                  Match each EventQuo expense category to a Xero expense account. Imported Xero bills are filed back
                  into the matching category.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {categories.length === 0 && (
                  <p className="text-sm text-muted-foreground">No expense categories yet.</p>
                )}
                {categories.map((cat) => (
                  <div key={cat.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <Label className="text-xs sm:w-48 shrink-0">{cat.name}</Label>
                    <Select
                      value={mappings[`expense_category:${cat.id}`] ?? undefined}
                      onValueChange={(v) => saveMapping("expense_category", cat.id, v, cat.name)}
                    >
                      <SelectTrigger className="max-w-md text-base sm:text-sm">
                        <SelectValue placeholder="Select a Xero account" />
                      </SelectTrigger>
                      <SelectContent>
                        {expenseAccounts.map((a) => (
                          <SelectItem key={a.id} value={a.code || a.name}>
                            {a.code ? `${a.code} — ` : ""}{a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="approvals">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Waiting for approval</CardTitle>
                <CardDescription>Items queued while your sync mode is “Automatic with approval”.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {pending.length === 0 && <p className="text-sm text-muted-foreground">Nothing waiting.</p>}
                {pending.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium capitalize">{p.entity_type}</p>
                      <p className="text-xs text-muted-foreground break-words">
                        {p.summary}{p.amount ? ` · ${Number(p.amount).toFixed(2)}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => decidePending(p.id, false)}>Dismiss</Button>
                      <Button size="sm" onClick={() => decidePending(p.id, true)}>Send to Xero</Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Recent sync activity</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {logs.length === 0 && <p className="text-sm text-muted-foreground">No activity yet.</p>}
                {logs.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 last:border-0">
                    <div className="min-w-0">
                      <p className="text-sm capitalize">
                        {l.direction === "push" ? "Sent" : "Imported"} {l.entity_type}
                      </p>
                      {l.message && <p className="text-xs text-muted-foreground break-words">{l.message}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={l.status === "success" ? "secondary" : "destructive"}>{l.status}</Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(l.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default XeroIntegration;
