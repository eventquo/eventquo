import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import SignaturePad from "@/components/SignaturePad";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Loader2, ScrollText, ShieldCheck, Clock, Check, FileText, MoreVertical, Trash2, XCircle, Search, FileSignature } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

interface AgreementRow {
  id: string;
  trip_id: string;
  title: string;
  body: string;
  status: string;
  signed_at: string | null;
  signed_by_name: string | null;
  signature_data: string | null;
  signer_ip: string | null;
  audit_trail: any[];
  is_planner_approved: boolean;
  planner_signed_at: string | null;
  planner_signature_data: string | null;
  created_at: string;
  trips?: { name: string; clients?: { first_name: string; last_name: string; email: string } | null } | null;
}

const PLANNER_CONSENT =
  "By drawing my signature, I (the planner) am counter-signing this agreement on behalf of my organization and intend it to be legally binding under the U.S. ESIGN Act and Canada's PIPEDA.";

const AdminAgreements = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [agreements, setAgreements] = useState<AgreementRow[]>([]);
  const [tab, setTab] = useState<"pending" | "executed" | "declined" | "all">("pending");
  const [reviewing, setReviewing] = useState<AgreementRow | null>(null);
  const [plannerSig, setPlannerSig] = useState<string | null>(null);
  const [plannerConsent, setPlannerConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ type: "delete" | "decline"; agreement: AgreementRow } | null>(null);
  const [search, setSearch] = useState("");

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await (supabase.from("agreements" as any) as any)
      .select("*, trips(name, clients(first_name, last_name, email))")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200);
    setAgreements((data as AgreementRow[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [orgId]);

  const filtered = useMemo(() => {
    let list = agreements;
    if (tab === "pending") list = list.filter((a) => a.status === "signed" && !a.is_planner_approved);
    else if (tab === "executed") list = list.filter((a) => a.is_planner_approved);
    else if (tab === "declined") list = list.filter((a) => a.status === "declined");
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((a) => {
        const c = a.trips?.clients;
        const haystack = [
          a.title,
          a.trips?.name,
          c?.first_name,
          c?.last_name,
          c?.email,
          a.signed_by_name,
          a.status,
        ].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(q);
      });
    }
    return list;
  }, [agreements, tab, search]);

  const stats = useMemo(() => {
    const pending = agreements.filter((a) => a.status === "signed" && !a.is_planner_approved).length;
    const executed = agreements.filter((a) => a.is_planner_approved).length;
    const declined = agreements.filter((a) => a.status === "declined").length;
    return { total: agreements.length, pending, executed, declined };
  }, [agreements]);

  const pendingCount = stats.pending;

  const handleApprove = async () => {
    if (!reviewing || !plannerSig || !plannerConsent || !user) return;
    setSaving(true);
    const now = new Date().toISOString();
    const newAuditEntry = {
      event: "planner_counter_signed",
      planner_id: user.id,
      signed_at: now,
      method: "drawn",
      consent: PLANNER_CONSENT,
    };
    const { error } = await (supabase.from("agreements" as any) as any)
      .update({
        is_planner_approved: true,
        planner_signed_at: now,
        planner_signature_data: plannerSig,
        planner_signer_id: user.id,
        audit_trail: [...(reviewing.audit_trail || []), newAuditEntry],
      })
      .eq("id", reviewing.id);
    setSaving(false);
    if (error) {
      toast.error("Failed to counter-sign");
      return;
    }
    toast.success("Agreement fully executed");
    setReviewing(null);
    setPlannerSig(null);
    setPlannerConsent(false);
    load();
  };

  const handleDelete = async (a: AgreementRow) => {
    const { error } = await (supabase.from("agreements" as any) as any).delete().eq("id", a.id);
    if (error) { toast.error("Failed to delete agreement"); return; }
    toast.success("Agreement deleted");
    setConfirmAction(null);
    setReviewing(null);
    load();
  };

  const handleDecline = async (a: AgreementRow) => {
    if (!user) return;
    const newAuditEntry = {
      event: "planner_declined",
      planner_id: user.id,
      signed_at: new Date().toISOString(),
    };
    const { error } = await (supabase.from("agreements" as any) as any)
      .update({
        status: "declined",
        audit_trail: [...(a.audit_trail || []), newAuditEntry],
      })
      .eq("id", a.id);
    if (error) { toast.error("Failed to decline agreement"); return; }
    toast.success("Agreement declined");
    setConfirmAction(null);
    setReviewing(null);
    load();
  };

  const statCards = [
    { key: "all" as const, label: "Total", value: stats.total, icon: FileText, iconBg: "bg-icon-sky", iconColor: "text-primary" },
    { key: "pending" as const, label: "Pending Signature", value: stats.pending, icon: Clock, iconBg: "bg-icon-rose", iconColor: "text-primary" },
    { key: "executed" as const, label: "Fully Executed", value: stats.executed, icon: ShieldCheck, iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
    { key: "declined" as const, label: "Declined", value: stats.declined, icon: XCircle, iconBg: "bg-icon-rose", iconColor: "text-primary" },
  ];

  return (
    <div>
      <AdminPageHeader
        title="Your Agreements List"
        icon={FileSignature}
        tabs={
          <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
            <TabsList>
              <TabsTrigger value="pending" className="gap-2" aria-label="Pending">
                <Clock className="w-4 h-4" />
                <span className="hidden sm:inline">Pending</span>
                {pendingCount > 0 && (
                  <Badge variant="destructive" className="ml-1">{pendingCount}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="executed" className="gap-2" aria-label="Executed">
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Executed</span>
              </TabsTrigger>
              <TabsTrigger value="declined" className="gap-2" aria-label="Declined">
                <XCircle className="w-4 h-4" />
                <span className="hidden sm:inline">Declined</span>
              </TabsTrigger>
              <TabsTrigger value="all" className="gap-2" aria-label="All">
                <FileText className="w-4 h-4" />
                <span className="hidden sm:inline">All</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {/* Stat cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {statCards.map((stat) => {
          const isActive = tab === stat.key;
          return (
            <button
              key={stat.key}
              onClick={() => setTab(stat.key)}
              className={cn(
                "rounded-xl border bg-card p-5 text-left transition-all hover:shadow-md",
                isActive && "border-primary/40 bg-primary/5"
              )}
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl ${stat.iconBg} flex items-center justify-center`}>
                  <stat.icon className={`w-5 h-5 ${stat.iconColor}`} />
                </div>
              </div>
              <p className="text-2xl font-semibold text-foreground">{stat.value}</p>
              <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{stat.label}</p>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search agreements, events, clients…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
            style={{ fontSize: 16 }}
          />
        </div>
      </div>

      <div>
          {loading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <FileText className="w-10 h-10 mx-auto mb-3 opacity-40" />
              <p className="text-sm">No agreements in this view.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((a) => (
                <div key={a.id} className="rounded-xl border bg-card p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-foreground truncate">{a.title}</h3>
                      {a.is_planner_approved ? (
                        <Badge className="bg-green-500/15 text-green-600 hover:bg-green-500/20 border-0">Fully Executed</Badge>
                      ) : a.status === "declined" ? (
                        <Badge variant="destructive" className="bg-destructive/15 text-destructive hover:bg-destructive/20 border-0">Declined</Badge>
                      ) : a.status === "signed" ? (
                        <Badge variant="destructive">Awaiting Counter-Signature</Badge>
                      ) : (
                        <Badge variant="secondary">{a.status}</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground truncate">
                      {a.trips?.name || "—"}
                      {a.trips?.clients && ` · ${a.trips.clients.first_name} ${a.trips.clients.last_name || ""}`}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Signed by clients: {a.signed_at ? format(new Date(a.signed_at), "MMM d, yyyy 'at' h:mm a") : "—"}
                      {a.signer_ip && ` · IP ${a.signer_ip}`}
                    </p>
                    {a.is_planner_approved && a.planner_signed_at && (
                      <p className="text-xs text-green-600 mt-0.5">
                        Counter-signed {format(new Date(a.planner_signed_at), "MMM d, yyyy 'at' h:mm a")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant={a.is_planner_approved ? "outline" : "default"}
                      onClick={() => { setReviewing(a); setPlannerSig(null); setPlannerConsent(false); }}
                      className="gap-2"
                    >
                      <ScrollText className="w-4 h-4" />
                      {a.is_planner_approved || a.status === "declined" ? "View" : "Review & Sign"}
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="More actions">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!a.is_planner_approved && a.status !== "declined" && (
                          <DropdownMenuItem onClick={() => setConfirmAction({ type: "decline", agreement: a })}>
                            <XCircle className="w-4 h-4 mr-2" /> Decline
                          </DropdownMenuItem>
                        )}
                        {!a.is_planner_approved && a.status !== "declined" && <DropdownMenuSeparator />}
                        <DropdownMenuItem
                          onClick={() => setConfirmAction({ type: "delete", agreement: a })}
                          className="text-destructive focus:text-destructive"
                        >
                          <Trash2 className="w-4 h-4 mr-2" /> Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              ))}
            </div>
          )}
      </div>

      <Dialog open={!!reviewing} onOpenChange={(o) => !o && setReviewing(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{reviewing?.title}</DialogTitle>
            <DialogDescription>
              {reviewing?.trips?.name}
              {reviewing?.trips?.clients && ` — ${reviewing.trips.clients.first_name} ${reviewing.trips.clients.last_name || ""}`}
            </DialogDescription>
          </DialogHeader>

          {reviewing && (
            <div className="space-y-5">
              <div
                className="prose prose-sm max-w-none text-foreground rounded-lg border p-4 bg-muted/20 max-h-[40vh] overflow-y-auto"
                dangerouslySetInnerHTML={{ __html: reviewing.body }}
              />

              <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Audit Trail</p>
                {(reviewing.audit_trail || []).length === 0 ? (
                  <p className="text-xs text-muted-foreground">No audit events recorded.</p>
                ) : (
                  <ul className="text-xs text-muted-foreground space-y-1">
                    {reviewing.audit_trail.map((e: any, i: number) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-green-500 mt-0.5 shrink-0" />
                        <span>
                          <strong className="text-foreground">{e.event === "planner_counter_signed" ? "Planner counter-signed" : `${e.signer_name || "Signer"} signed`}</strong>
                          {e.signed_at && ` on ${format(new Date(e.signed_at), "MMM d, yyyy 'at' h:mm a")}`}
                          {e.ip && ` · IP ${e.ip}`}
                          {e.method && ` · ${e.method}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {reviewing.is_planner_approved ? (
                <div className="rounded-lg border-2 border-green-500/30 bg-green-50/50 dark:bg-green-950/20 p-4 space-y-2">
                  <p className="text-sm font-semibold text-green-700 dark:text-green-400 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5" /> Fully Executed
                  </p>
                  {reviewing.planner_signature_data && (
                    <img src={reviewing.planner_signature_data} alt="Planner signature" className="max-h-24 bg-white rounded p-2" />
                  )}
                </div>
              ) : (
                <div className="space-y-4 border-t pt-5">
                  <div>
                    <p className="text-sm font-semibold text-foreground mb-1">Add your counter-signature</p>
                    <p className="text-xs text-muted-foreground mb-3">All client signers have signed. Add your signature to fully execute this agreement.</p>
                    <SignaturePad value={plannerSig} onChange={setPlannerSig} height={180} />
                  </div>

                  <label className="flex items-start gap-3 text-sm cursor-pointer p-3 rounded-lg border bg-muted/20">
                    <Checkbox checked={plannerConsent} onCheckedChange={(c) => setPlannerConsent(!!c)} className="mt-0.5" />
                    <span className="text-xs text-muted-foreground leading-relaxed">{PLANNER_CONSENT}</span>
                  </label>

                  <Button
                    onClick={handleApprove}
                    disabled={!plannerSig || !plannerConsent || saving}
                    size="lg"
                    className="w-full gap-2"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    Counter-Sign &amp; Fully Execute
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmAction} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "delete" ? "Delete agreement?" : "Decline agreement?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "delete"
                ? "This permanently removes the agreement and its audit trail. This cannot be undone."
                : "Marks the agreement as declined. The signing link will no longer be valid and signers will not be able to sign."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!confirmAction) return;
                if (confirmAction.type === "delete") handleDelete(confirmAction.agreement);
                else handleDecline(confirmAction.agreement);
              }}
              className={confirmAction?.type === "delete" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              {confirmAction?.type === "delete" ? "Delete" : "Decline"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminAgreements;
