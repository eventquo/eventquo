import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, CheckCircle2, XCircle, FileSignature } from "lucide-react";
import { toast } from "sonner";
import { formatMoney, CurrencyCode } from "@/hooks/useOrgCurrency";

interface LineItem {
  id: string;
  sort_order: number;
  description: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  is_optional: boolean;
  client_accepted: boolean;
}

const PublicProposal = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [proposal, setProposal] = useState<any>(null);
  const [org, setOrg] = useState<any>(null);
  const [items, setItems] = useState<LineItem[]>([]);
  const [decision, setDecision] = useState<"approve" | "decline" | null>(null);
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (!token) return;
    const { data, error } = await supabase.rpc("get_proposal_by_token" as any, { _token: token });
    if (error || !data) { setLoading(false); return; }
    const payload: any = data;
    setProposal(payload.proposal);
    setOrg(payload.org);
    setItems(payload.line_items || []);
    setLoading(false);
    // mark viewed
    supabase.rpc("mark_proposal_viewed" as any, { _token: token });
  };

  useEffect(() => { load(); }, [token]);

  const toggleAddon = async (item: LineItem) => {
    if (proposal?.status === "approved" || proposal?.status === "declined") return;
    const next = !item.client_accepted;
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, client_accepted: next } : i));
    const { error } = await supabase.rpc("toggle_proposal_addon" as any, { _token: token, _line_item_id: item.id, _accepted: next });
    if (error) {
      toast.error(error.message);
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, client_accepted: !next } : i));
    }
  };

  const submit = async () => {
    if (!decision) return;
    if (decision === "approve" && !name.trim()) { toast.error("Please enter your name"); return; }
    setSubmitting(true);
    const { error } = await supabase.rpc("submit_proposal_decision" as any, {
      _token: token,
      _decision: decision === "approve" ? "approved" : "declined",
      _name: name || null,
      _reason: reason || null,
    });
    if (error) { toast.error(error.message); setSubmitting(false); return; }
    toast.success(decision === "approve" ? "Proposal approved — thank you!" : "Response sent");
    await load();
    setSubmitting(false);
    setDecision(null);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  if (!proposal) return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
      <FileSignature className="w-10 h-10 text-muted-foreground/40 mb-3" />
      <p className="text-muted-foreground">Proposal not found or no longer available.</p>
    </div>
  );

  const currency = (proposal.currency || "USD").toUpperCase() as CurrencyCode;
  const fmt = (n: number) => formatMoney(n, currency, { showCode: false });

  const liveSubtotal = items.filter(i => !i.is_optional || i.client_accepted).reduce((s, i) => s + Number(i.quantity) * Number(i.unit_price), 0);
  const liveTax = liveSubtotal * (Number(proposal.tax_rate || 0) / 100);
  const liveTotal = liveSubtotal + liveTax;

  const locked = proposal.status === "approved" || proposal.status === "declined" || proposal.status === "expired";

  return (
    <div className="min-h-screen bg-muted/30 py-8 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="bg-background border border-border rounded-md p-6 mb-4">
          <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
            <div className="flex items-center gap-3">
              {org?.logo_url && <img src={org.logo_url} alt={org.name} className="w-12 h-12 rounded object-cover" />}
              <div>
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Proposal from</p>
                <p className="font-serif text-lg">{org?.name}</p>
              </div>
            </div>
            <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-1 rounded-full bg-muted text-muted-foreground">{proposal.status}</span>
          </div>
          <h1 className="text-2xl font-serif font-bold">{proposal.title}</h1>
          {proposal.expires_at && (
            <p className="text-xs text-muted-foreground mt-2">Expires {new Date(proposal.expires_at).toLocaleDateString()}</p>
          )}
        </div>

        {proposal.cover_note && (
          <div className="bg-background border border-border rounded-md p-6 mb-4 whitespace-pre-wrap text-sm leading-relaxed">
            {proposal.cover_note}
          </div>
        )}

        {/* Line items */}
        <div className="bg-background border border-border rounded-md p-6 mb-4">
          <h2 className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-3">Package</h2>
          <div className="divide-y divide-border">
            {items.filter(i => !i.is_optional).map(it => (
              <div key={it.id} className="py-3 flex items-start justify-between gap-3">
                <div className="flex-1">
                  <p className="text-sm">{it.description || "—"}</p>
                  {it.quantity > 1 && <p className="text-xs text-muted-foreground">Qty {it.quantity} × {fmt(it.unit_price)}</p>}
                </div>
                <p className="text-sm font-medium">{fmt(Number(it.quantity) * Number(it.unit_price))}</p>
              </div>
            ))}
          </div>

          {items.some(i => i.is_optional) && (
            <>
              <h3 className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mt-6 mb-3">Optional Add-ons</h3>
              <div className="divide-y divide-border">
                {items.filter(i => i.is_optional).map(it => (
                  <div key={it.id} className="py-3 flex items-center justify-between gap-3">
                    <label className="flex items-center gap-3 cursor-pointer flex-1">
                      <input type="checkbox" checked={it.client_accepted} onChange={() => toggleAddon(it)} disabled={locked} className="w-4 h-4" />
                      <div className="flex-1">
                        <p className="text-sm">{it.description}</p>
                        {it.quantity > 1 && <p className="text-xs text-muted-foreground">Qty {it.quantity} × {fmt(it.unit_price)}</p>}
                      </div>
                    </label>
                    <p className="text-sm font-medium">{fmt(Number(it.quantity) * Number(it.unit_price))}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="border-t border-border mt-4 pt-4 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{fmt(liveSubtotal)}</span></div>
            {Number(proposal.tax_rate) > 0 && (
              <div className="flex justify-between"><span className="text-muted-foreground">Tax ({proposal.tax_rate}%)</span><span>{fmt(liveTax)}</span></div>
            )}
            <div className="flex justify-between font-bold text-lg pt-2 border-t border-border">
              <span>Total</span><span>{fmt(liveTotal)}</span>
            </div>
          </div>
        </div>

        {proposal.terms && (
          <div className="bg-background border border-border rounded-md p-6 mb-4">
            <h2 className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-2">Terms</h2>
            <div className="text-sm whitespace-pre-wrap leading-relaxed">{proposal.terms}</div>
          </div>
        )}

        {/* Decision */}
        {locked ? (
          <div className={`rounded-md p-5 text-center ${proposal.status === "approved" ? "bg-green-50 border border-green-200" : "bg-muted border border-border"}`}>
            {proposal.status === "approved" ? (
              <><CheckCircle2 className="w-8 h-8 text-green-600 mx-auto mb-2" />
              <p className="font-medium">Approved by {proposal.approved_by_name || "client"}</p></>
            ) : proposal.status === "declined" ? (
              <><XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="font-medium">Declined</p></>
            ) : (
              <p className="text-muted-foreground">This proposal has expired.</p>
            )}
          </div>
        ) : !decision ? (
          <div className="flex gap-3">
            <Button onClick={() => setDecision("approve")} className="flex-1 bg-green-600 hover:bg-green-700 text-white gap-2">
              <CheckCircle2 className="w-4 h-4" /> Approve Proposal
            </Button>
            <Button onClick={() => setDecision("decline")} variant="outline" className="flex-1 gap-2">
              <XCircle className="w-4 h-4" /> Decline
            </Button>
          </div>
        ) : (
          <div className="bg-background border border-border rounded-md p-5 space-y-3">
            <h3 className="font-medium">{decision === "approve" ? "Approve & sign" : "Decline this proposal"}</h3>
            {decision === "approve" && (
              <Input placeholder="Your full name" value={name} onChange={e => setName(e.target.value)} style={{ fontSize: 16 }} />
            )}
            <Textarea placeholder={decision === "approve" ? "Comments (optional)" : "Reason (optional)"} value={reason} onChange={e => setReason(e.target.value)} rows={3} />
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" onClick={() => setDecision(null)}>Cancel</Button>
              <Button onClick={submit} disabled={submitting} className={decision === "approve" ? "bg-green-600 hover:bg-green-700 text-white" : ""}>
                {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Confirm {decision === "approve" ? "Approval" : "Decline"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicProposal;
