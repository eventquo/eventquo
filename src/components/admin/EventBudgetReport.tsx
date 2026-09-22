import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarClock, AlertTriangle, CheckCircle2, TrendingUp, ListPlus, Loader2, Printer, Download } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

interface ContactOption { id: string; first_name: string; last_name: string | null; }
interface VendorOption { id: string; name: string; }

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  tripName: string;
  budget: number;
  associatedContacts?: ContactOption[];
  eventVendors?: VendorOption[];
}

interface VendorRow {
  tv_id: string;
  vendor_name: string;
  vendor_category: string | null;
  vendor_type: string;
  contract_price: number;
  extras: number;
  deposit_amount: number;
  balance_due_date: string | null;
  charge_mgmt_fee: boolean;
  total_paid: number;
}

const EventBudgetReport = ({ open, onOpenChange, tripId, tripName, budget, associatedContacts = [], eventVendors = [] }: Props) => {
  const { user } = useAuth();
  const orgId = useOrgId();
  const [rows, setRows] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingTodoFor, setCreatingTodoFor] = useState<string | null>(null);
  const [todoAssignee, setTodoAssignee] = useState("planner");
  const [savingTodo, setSavingTodo] = useState(false);
  const [existingTodoVendors, setExistingTodoVendors] = useState<Set<string>>(new Set());
  const printRef = useRef<HTMLDivElement>(null);
  const [designs, setDesigns] = useState<Array<{ id: string; name: string; is_default: boolean }>>([]);
  const [selectedDesignId, setSelectedDesignId] = useState<string>("");
  const [generatingPdf, setGeneratingPdf] = useState(false);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data } = await (supabase.from("budget_report_designs" as any) as any)
        .select("id, name, is_default")
        .order("is_default", { ascending: false })
        .order("updated_at", { ascending: false });
      const list = ((data as any[]) || []) as Array<{ id: string; name: string; is_default: boolean }>;
      setDesigns(list);
      setSelectedDesignId(prev => prev || list.find(d => d.is_default)?.id || "");
    })();
  }, [open]);

  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    try {
      const res = await supabase.functions.invoke("generate-budget-report-pdf", {
        body: { tripId, designId: selectedDesignId || null },
      });
      if (res.error) throw new Error(res.error.message);
      const html = (res.data as any)?.html;
      if (!html) throw new Error("No PDF content returned");
      const blob = new Blob([html], { type: "text/html" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err: any) {
      toast.error(err.message || "Failed to generate PDF");
    }
    setGeneratingPdf(false);
  };

  const handlePrint = () => {
    if (!printRef.current) return;
    const printContent = printRef.current.innerHTML;
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`
      <html><head><title>Budget Report – ${tripName}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #1a1a1a; }
        .summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 24px; }
        .summary-card { border: 1px solid #e5e5e5; border-radius: 8px; padding: 12px; }
        .summary-label { font-size: 9px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; color: #888; margin-bottom: 4px; }
        .summary-value { font-size: 18px; font-weight: 700; }
        .summary-sub { font-size: 11px; color: #888; margin-top: 2px; }
        .vendor-card { border: 1px solid #e5e5e5; border-radius: 8px; padding: 12px; margin-bottom: 8px; page-break-inside: avoid; }
        .vendor-card.overdue { border-color: #ef4444; background: #fef2f2; }
        .vendor-name { font-size: 13px; font-weight: 600; }
        .vendor-cat { font-size: 10px; color: #888; }
        .line-item { display: flex; justify-content: space-between; font-size: 11px; font-family: monospace; padding: 2px 0; }
        .line-item.total { border-top: 1px solid #e5e5e5; padding-top: 4px; margin-top: 4px; font-weight: 600; }
        .badge { display: inline-block; font-size: 9px; font-weight: 600; padding: 2px 8px; border-radius: 12px; }
        .badge-paid { background: #dcfce7; color: #16a34a; }
        .badge-overdue { background: #fee2e2; color: #dc2626; }
        .due-date { font-size: 11px; color: #888; margin-top: 6px; }
        .due-date.overdue { color: #dc2626; font-weight: 600; }
        .section-title { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.1em; color: #888; margin-bottom: 12px; }
        h1 { font-size: 18px; margin-bottom: 4px; }
        .subtitle { font-size: 12px; color: #888; margin-bottom: 20px; }
        .text-over { color: #dc2626; }
        .text-under { color: #16a34a; }
        .no-print { display: none !important; }
        @media print { body { padding: 16px; } }
      </style></head><body>
      <h1>Event Budget Report</h1>
      <p class="subtitle">${tripName} — Generated ${new Date().toLocaleDateString()}</p>
      ${printContent}
      </body></html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 400);
  };

  // Fetch existing payment todos for this event to prevent duplicates
  const fetchExistingTodos = async () => {
    const { data } = await (supabase.from("event_todos" as any) as any)
      .select("title")
      .eq("trip_id", tripId)
      .eq("category", "Payments");
    const names = new Set<string>();
    ((data as any[]) || []).forEach((t: any) => {
      // Extract vendor name from title pattern "Pay balance for VendorName —"
      const match = t.title?.match(/^Pay balance for (.+?) —/);
      if (match) names.add(match[1]);
    });
    setExistingTodoVendors(names);
  };

  const handleCreateTodo = async (r: VendorRow) => {
    if (!user || !orgId) return;
    setSavingTodo(true);
    let assigned_type = "planner";
    let assigned_client_id: string | null = null;
    let assigned_vendor_id: string | null = null;
    if (todoAssignee.startsWith("contact:")) { assigned_type = "contact"; assigned_client_id = todoAssignee.replace("contact:", ""); }
    else if (todoAssignee.startsWith("vendor:")) { assigned_type = "vendor"; assigned_vendor_id = todoAssignee.replace("vendor:", ""); }

    const balance = r.contract_price + r.extras - r.total_paid;
    const { error } = await (supabase.from("event_todos" as any) as any).insert({
      trip_id: tripId,
      title: `Pay balance for ${r.vendor_name} — $${balance.toFixed(2)}`,
      description: `Company balance of $${balance.toFixed(2)} due ${r.balance_due_date ? new Date(r.balance_due_date + 'T00:00:00').toLocaleDateString() : 'TBD'}`,
      priority: "high",
      due_date: r.balance_due_date || null,
      category: "Payments",
      assigned_type,
      assigned_client_id,
      assigned_vendor_id,
      created_by: user.id,
      org_id: orgId,
    });
    setSavingTodo(false);
    setCreatingTodoFor(null);
    setTodoAssignee("planner");
    if (error) { toast.error("Failed to create to-do"); return; }
    toast.success("To-do created");
    setExistingTodoVendors(prev => new Set(prev).add(r.vendor_name));
  };

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetchExistingTodos();
    (async () => {
      const { data: tvs } = await (supabase.from("trip_vendors" as any) as any)
        .select("id, vendor_id, item_name, category, estimated_budget, cost, extras, deposit_amount, balance_due_date, charge_mgmt_fee")
        .eq("trip_id", tripId);

      if (!tvs || tvs.length === 0) { setRows([]); setLoading(false); return; }

      const vendorIds = (tvs as any[]).map((t: any) => t.vendor_id).filter(Boolean);
      const tvIds = (tvs as any[]).map((t: any) => t.id);

      const [{ data: vendors }, { data: payments }] = await Promise.all([
        vendorIds.length > 0
          ? supabase.from("vendors").select("id, name, category, vendor_type").in("id", vendorIds)
          : Promise.resolve({ data: [] as any[] }),
        (supabase.from("trip_vendor_payments" as any) as any).select("trip_vendor_id, amount").in("trip_vendor_id", tvIds),
      ]);

      const vendorMap = new Map((vendors || []).map((v: any) => [v.id, v]));
      const paidMap = new Map<string, number>();
      ((payments as any[]) || []).forEach((p: any) => {
        paidMap.set(p.trip_vendor_id, (paidMap.get(p.trip_vendor_id) || 0) + (p.amount || 0));
      });

      const result: VendorRow[] = (tvs as any[]).map((tv: any) => {
        const v = tv.vendor_id ? (vendorMap.get(tv.vendor_id) as any) : null;
        return {
          tv_id: tv.id,
          vendor_name: tv.item_name || v?.name || "Untitled item",
          vendor_category: tv.category || v?.category || null,
          vendor_type: v?.vendor_type || "service",
          contract_price: tv.cost || 0,
          extras: tv.extras || 0,
          deposit_amount: tv.deposit_amount || 0,
          balance_due_date: tv.balance_due_date || null,
          charge_mgmt_fee: tv.charge_mgmt_fee,
          total_paid: paidMap.get(tv.id) || 0,
        };
      });

      setRows(result.sort((a, b) => {
        if (a.balance_due_date && b.balance_due_date) return a.balance_due_date.localeCompare(b.balance_due_date);
        if (a.balance_due_date) return -1;
        if (b.balance_due_date) return 1;
        return a.vendor_name.localeCompare(b.vendor_name);
      }));
      setLoading(false);
    })();
  }, [open, tripId]);

  const totalContract = rows.reduce((s, r) => s + r.contract_price + r.extras, 0);
  const totalDeposits = rows.reduce((s, r) => s + r.deposit_amount, 0);
  const totalPaid = rows.reduce((s, r) => s + r.total_paid, 0);
  const totalOwing = totalContract - totalPaid;
  const today = format(new Date(), "yyyy-MM-dd");
  const overdue = rows.filter(r => r.balance_due_date && r.balance_due_date < today && (r.contract_price + r.extras - r.total_paid) > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
        <SheetHeader className="mb-4">
          <div className="flex items-center justify-between">
            <SheetTitle className="font-serif text-xl flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" /> Event Budget Report
            </SheetTitle>
            {!loading && rows.length > 0 && (
              <div className="flex items-center gap-1.5">
                {designs.length > 0 && (
                  <Select value={selectedDesignId || "__default__"} onValueChange={(v) => setSelectedDesignId(v === "__default__" ? "" : v)}>
                    <SelectTrigger className="h-8 text-xs w-[140px]">
                      <SelectValue placeholder="Template" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__default__">Default layout</SelectItem>
                      {designs.map(d => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}{d.is_default ? " ★" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={handleDownloadPdf} disabled={generatingPdf}>
                  {generatingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  Budget PDF
                </Button>
                <Button size="sm" variant="ghost" className="gap-1.5 text-xs" onClick={handlePrint}>
                  <Printer className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{tripName}</p>
        </SheetHeader>

        {loading ? (
          <p className="text-muted-foreground text-sm text-center py-12">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground text-sm text-center py-12">No companies assigned to this event.</p>
        ) : (
          <div ref={printRef} className="space-y-6">
            {/* Summary cards */}
            <div className="summary-grid grid grid-cols-2 gap-3">
              <div className="summary-card rounded-xl border bg-card p-4">
                <p className="summary-label text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-1">Total Contract</p>
                <p className="summary-value text-xl font-bold text-foreground">${totalContract.toFixed(2)}</p>
                {budget > 0 && (
                  <p className={`summary-sub text-xs mt-1 ${totalContract > budget ? 'text-destructive text-over' : 'text-primary text-under'}`}>
                    {totalContract > budget ? `$${(totalContract - budget).toFixed(2)} over budget` : `$${(budget - totalContract).toFixed(2)} under budget`}
                  </p>
                )}
              </div>
              <div className="summary-card rounded-xl border bg-card p-4">
                <p className="summary-label text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-1">Total Paid</p>
                <p className="summary-value text-xl font-bold text-accent">${totalPaid.toFixed(2)}</p>
                <p className="summary-sub text-xs text-muted-foreground mt-1">
                  ${totalOwing.toFixed(2)} remaining
                </p>
              </div>
              <div className="summary-card rounded-xl border bg-card p-4">
                <p className="summary-label text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-1">Deposits</p>
                <p className="summary-value text-xl font-bold text-foreground">${totalDeposits.toFixed(2)}</p>
              </div>
              <div className="summary-card rounded-xl border bg-card p-4">
                <p className="summary-label text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-1">Overdue</p>
                <p className={`summary-value text-xl font-bold ${overdue.length > 0 ? 'text-destructive' : 'text-accent'}`}>
                  {overdue.length} company{overdue.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            {/* Vendor breakdown */}
            <div>
              <h3 className="section-title text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">Company Breakdown</h3>
              <div className="space-y-3">
                {rows.map((r) => {
                  const total = r.contract_price + r.extras;
                  const balance = total - r.total_paid;
                  const isOverdue = r.balance_due_date && r.balance_due_date < today && balance > 0;
                  const isPaid = balance <= 0;

                    return (
                      <div key={r.tv_id} className={`vendor-card rounded-xl border p-4 ${isOverdue ? 'overdue border-destructive/30 bg-destructive/5' : 'bg-card'}`}>
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="vendor-name text-sm font-semibold text-foreground">{r.vendor_name}</p>
                          {r.vendor_category && <p className="vendor-cat text-[10px] text-muted-foreground">{r.vendor_category}</p>}
                        </div>
                        {isPaid ? (
                          <span className="badge badge-paid flex items-center gap-1 text-[10px] font-semibold text-accent bg-accent/10 px-2 py-1 rounded-full">
                            <CheckCircle2 className="w-3 h-3" /> Paid
                          </span>
                        ) : isOverdue ? (
                          <span className="badge badge-overdue flex items-center gap-1 text-[10px] font-semibold text-destructive bg-destructive/10 px-2 py-1 rounded-full">
                            <AlertTriangle className="w-3 h-3" /> Overdue
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1 text-xs font-mono">
                        <div className="line-item flex justify-between">
                          <span className="text-muted-foreground">Contract</span>
                          <span className="text-foreground">${r.contract_price.toFixed(2)}</span>
                        </div>
                        {r.extras > 0 && (
                          <div className="line-item flex justify-between">
                            <span className="text-muted-foreground">+ Extras</span>
                            <span className="text-foreground">${r.extras.toFixed(2)}</span>
                          </div>
                        )}
                        {r.deposit_amount > 0 && (
                          <div className="line-item flex justify-between">
                            <span className="text-muted-foreground">Deposit</span>
                            <span className="text-primary">${r.deposit_amount.toFixed(2)}</span>
                          </div>
                        )}
                        <div className="line-item flex justify-between">
                          <span className="text-muted-foreground">Paid</span>
                          <span className="text-accent">${r.total_paid.toFixed(2)}</span>
                        </div>
                        <div className="line-item total flex justify-between pt-1 border-t border-border">
                          <span className="font-medium text-muted-foreground">Balance</span>
                          <span className={`font-semibold ${balance <= 0 ? 'text-accent' : 'text-foreground'}`}>${balance.toFixed(2)}</span>
                        </div>
                      </div>

                      {r.balance_due_date && (
                        <div className={`due-date flex items-center gap-1.5 mt-2 text-xs ${isOverdue ? 'overdue' : ''}`}>
                          <CalendarClock className={`w-3.5 h-3.5 ${isOverdue ? 'text-destructive' : 'text-muted-foreground'}`} />
                          <span className={isOverdue ? 'text-destructive font-semibold' : 'text-muted-foreground'}>
                            Balance due {new Date(r.balance_due_date + 'T00:00:00').toLocaleDateString()}
                          </span>
                        </div>
                      )}

                      {/* Create To-Do button — show when there's a balance */}
                      {balance > 0 && (
                        <div className="no-print mt-3">
                          {creatingTodoFor === r.tv_id ? (
                            <div className="flex items-center gap-2">
                              <Select value={todoAssignee} onValueChange={setTodoAssignee}>
                                <SelectTrigger className="h-8 text-xs flex-1">
                                  <SelectValue placeholder="Assign to…" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="planner">Planner (me)</SelectItem>
                                  {associatedContacts.map(c => (
                                    <SelectItem key={c.id} value={`contact:${c.id}`}>
                                      {c.first_name} {c.last_name || ""}
                                    </SelectItem>
                                  ))}
                                  {eventVendors.map(v => (
                                    <SelectItem key={v.id} value={`vendor:${v.id}`}>
                                      {v.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Button size="sm" className="h-8 text-xs" disabled={savingTodo} onClick={() => handleCreateTodo(r)}>
                                {savingTodo ? <Loader2 className="h-3 w-3 animate-spin" /> : "Create"}
                              </Button>
                              <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setCreatingTodoFor(null); setTodoAssignee("planner"); }}>
                                Cancel
                              </Button>
                            </div>
                          ) : existingTodoVendors.has(r.vendor_name) ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1.5 w-full opacity-50"
                              disabled
                            >
                              <CheckCircle2 className="h-3 w-3" /> To-Do Already Created
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs gap-1.5 w-full"
                              onClick={() => { setCreatingTodoFor(r.tv_id); setTodoAssignee("planner"); }}
                            >
                              <ListPlus className="h-3 w-3" /> Create Payment To-Do
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default EventBudgetReport;
