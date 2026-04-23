import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CheckCircle2, SkipForward, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Item = {
  id: string;
  entity_type: string;
  status: string;
  raw_payload: any;
  mapped_payload: any;
  error_message: string | null;
};

const TABS = [
  { value: "contact", label: "Contacts" },
  { value: "event", label: "Events" },
  { value: "guest", label: "Guests" },
  { value: "floor_plan", label: "Floor Plans" },
  { value: "task_template", label: "Templates" },
  { value: "invoice", label: "Invoices" },
  { value: "errors", label: "Errors" },
];

export default function ReviewApproveTable({ runId }: { runId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [activeTab, setActiveTab] = useState("contact");
  const [approving, setApproving] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from("migration_items")
      .select("id, entity_type, status, raw_payload, mapped_payload, error_message")
      .eq("run_id", runId)
      .order("created_at", { ascending: false })
      .limit(500);
    setItems((data as Item[]) || []);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`approve-${runId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "migration_items", filter: `run_id=eq.${runId}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId]);

  const filtered = useMemo(() => {
    if (activeTab === "errors") return items.filter((i) => i.status === "error" || i.status === "skipped");
    return items.filter((i) => i.entity_type === activeTab);
  }, [items, activeTab]);

  const callApprove = async (itemIds?: string[]) => {
    setApproving(true);
    const { data, error } = await supabase.functions.invoke("migrate-approve", {
      body: { run_id: runId, item_ids: itemIds },
    });
    setApproving(false);
    if (error) {
      toast.error("Approval failed");
      return;
    }
    toast.success(
      `Imported ${data?.imported ?? 0} • Skipped ${data?.skipped ?? 0} • Errors ${data?.errors ?? 0}`,
    );
    load();
  };

  const skipItem = async (id: string) => {
    await supabase.from("migration_items").update({ status: "skipped" }).eq("id", id);
    load();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Review &amp; approve</CardTitle>
            <CardDescription>
              Inspect mapped fields before they're written to your contacts, events, and invoices.
            </CardDescription>
          </div>
          <Button onClick={() => callApprove()} disabled={approving}>
            {approving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Approving…
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-2 h-4 w-4" /> Approve all mapped
              </>
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="flex-wrap">
            {TABS.map((t) => {
              const count =
                t.value === "errors"
                  ? items.filter((i) => i.status === "error" || i.status === "skipped").length
                  : items.filter((i) => i.entity_type === t.value).length;
              return (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                  <Badge variant="secondary" className="ml-2">
                    {count}
                  </Badge>
                </TabsTrigger>
              );
            })}
          </TabsList>

          {TABS.map((t) => (
            <TabsContent key={t.value} value={t.value} className="mt-4">
              {filtered.length === 0 ? (
                <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
                  Nothing here yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mapped</TableHead>
                        <TableHead className="hidden md:table-cell">Raw</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((it) => (
                        <TableRow key={it.id}>
                          <TableCell className="align-top">
                            <pre className="max-w-sm whitespace-pre-wrap break-words text-xs">
                              {JSON.stringify(it.mapped_payload, null, 2)}
                            </pre>
                          </TableCell>
                          <TableCell className="hidden align-top md:table-cell">
                            <pre className="max-w-sm whitespace-pre-wrap break-words text-xs text-muted-foreground">
                              {JSON.stringify(it.raw_payload, null, 2)}
                            </pre>
                          </TableCell>
                          <TableCell className="align-top">
                            <Badge
                              variant={
                                it.status === "imported"
                                  ? "default"
                                  : it.status === "error"
                                    ? "destructive"
                                    : "secondary"
                              }
                              className="capitalize"
                            >
                              {it.status}
                            </Badge>
                            {it.error_message && (
                              <p className="mt-1 text-xs text-destructive">{it.error_message}</p>
                            )}
                          </TableCell>
                          <TableCell className="space-x-2 text-right align-top">
                            {it.status === "mapped" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => callApprove([it.id])}
                                  disabled={approving}
                                >
                                  <CheckCircle2 className="mr-1 h-3 w-3" /> Approve
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => skipItem(it.id)}>
                                  <SkipForward className="mr-1 h-3 w-3" /> Skip
                                </Button>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}
