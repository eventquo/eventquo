import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, CheckCircle2, XCircle, FileSignature, Mail, Phone, Globe,
  ShieldCheck, Clock, Sparkles,
} from "lucide-react";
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
    const { data } = await supabase.rpc("get_proposal_by_token" as any, { _token: token });
    if (!data) { setLoading(false); return; }
    const payload: any = data;
    setProposal(payload.proposal);
    setOrg(payload.org);
    setItems(payload.line_items || []);
    setLoading(false);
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
    if (decision === "approve" && !name.trim()) { toast.error("Please enter your full name to sign"); return; }
    setSubmitting(true);
    const { error } = await supabase.rpc("submit_proposal_decision" as any, {
      _token: token,
      _decision: decision === "approve" ? "approved" : "declined",
      _name: name || null,
      _reason: reason || null,
    });
    if (error) { toast.error(error.message); setSubmitting(false); return; }
    toast.success(decision === "approve" ? "Approved — thank you!" : "Response sent");
    await load();
    setSubmitting(false);
    setDecision(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }
  if (!proposal) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-white">
        <FileSignature className="w-10 h-10 text-slate-300 mb-3" />
        <p className="text-slate-500">Proposal not found or no longer available.</p>
      </div>
    );
  }

  const brand = org?.brand_color || "#131919";
  const currency = (proposal.currency || "USD").toUpperCase() as CurrencyCode;
  const fmt = (n: number) => formatMoney(n, currency, { showCode: false });

  const requiredItems = items.filter(i => !i.is_optional);
  const optionalItems = items.filter(i => i.is_optional);

  const liveSubtotal = useMemo(
    () => items.filter(i => !i.is_optional || i.client_accepted)
      .reduce((s, i) => s + Number(i.quantity) * Number(i.unit_price), 0),
    [items]
  );
  const liveTax = liveSubtotal * (Number(proposal.tax_rate || 0) / 100);
  const liveTotal = liveSubtotal + liveTax;

  const locked = proposal.status === "approved" || proposal.status === "declined" || proposal.status === "expired";

  const statusBadge = (() => {
    const map: Record<string, { bg: string; text: string; label: string }> = {
      draft: { bg: "bg-slate-100", text: "text-slate-600", label: "Draft" },
      sent: { bg: "bg-blue-50", text: "text-blue-700", label: "Awaiting your review" },
      viewed: { bg: "bg-blue-50", text: "text-blue-700", label: "Awaiting your review" },
      approved: { bg: "bg-emerald-50", text: "text-emerald-700", label: "Approved" },
      declined: { bg: "bg-rose-50", text: "text-rose-700", label: "Declined" },
      expired: { bg: "bg-amber-50", text: "text-amber-700", label: "Expired" },
    };
    return map[proposal.status] || map.draft;
  })();

  return (
    <div className="min-h-screen bg-white text-slate-900" style={{ fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Org header image — full width, at very top */}
      {org?.header_image_url && (
        <div className="w-full">
          <img
            src={org.header_image_url}
            alt={org?.name || ""}
            className="w-full h-40 sm:h-56 md:h-72 object-cover"
          />
        </div>
      )}

      {/* Org bar */}
      <header className="border-b border-slate-200/80 bg-white">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-5 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            {org?.logo_url ? (
              <img src={org.logo_url} alt={org.name} className="h-10 w-auto max-w-[160px] object-contain" />
            ) : org?.monogram_url ? (
              <img src={org.monogram_url} alt={org.name} className="h-10 w-10 object-contain rounded-md" />
            ) : (
              <div
                className="h-10 w-10 rounded-md flex items-center justify-center text-white font-semibold text-sm tracking-wider"
                style={{ background: brand }}
              >
                {(org?.name || "").slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="leading-tight">
              <p className="text-[15px] font-semibold text-slate-900">{org?.name}</p>
              {org?.tagline && <p className="text-xs text-slate-500">{org.tagline}</p>}
            </div>
          </div>
          <span className={`text-[10.5px] uppercase tracking-[0.14em] font-semibold px-2.5 py-1 rounded-full ${statusBadge.bg} ${statusBadge.text}`}>
            {statusBadge.label}
          </span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-12 space-y-8">
        {/* Title block */}
        <div className="pb-2">
          <p className="text-[10.5px] uppercase tracking-[0.2em] text-slate-400 mb-3 font-semibold">Proposal</p>
          <h1 className="text-3xl sm:text-[40px] font-semibold leading-[1.1] tracking-tight text-slate-900">
            {proposal.title}
          </h1>
          <div className="flex items-center gap-5 mt-4 text-[12.5px] text-slate-500 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: brand }} />
              Prepared by {org?.name}
            </span>
            {proposal.expires_at && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Valid until {new Date(proposal.expires_at).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
              </span>
            )}
          </div>
          <div className="mt-6 h-px w-12" style={{ background: brand }} />
        </div>

        {/* Cover note */}
        {proposal.cover_note && (
          <section className="bg-background border border-border/70 rounded-xl p-6 sm:p-7 shadow-sm">
            <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/90">
              {proposal.cover_note}
            </div>
          </section>
        )}

        {/* Line items */}
        <section className="bg-background border border-border/70 rounded-xl shadow-sm overflow-hidden">
          <div
            className="px-6 sm:px-7 py-4 border-b border-border/60 flex items-center justify-between"
            style={{ background: `linear-gradient(180deg, ${brand}08, transparent)` }}
          >
            <h2 className="text-sm font-semibold text-foreground tracking-tight">What's included</h2>
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{currency}</span>
          </div>

          <div className="px-6 sm:px-7 py-2">
            {requiredItems.map(it => (
              <div key={it.id} className="py-4 flex items-start justify-between gap-4 border-b border-border/40 last:border-0">
                <div className="flex-1 min-w-0">
                  <p className="text-[14.5px] text-foreground leading-snug">{it.description || "—"}</p>
                  {it.quantity > 1 && (
                    <p className="text-xs text-muted-foreground mt-0.5">{it.quantity} × {fmt(it.unit_price)}</p>
                  )}
                </div>
                <p className="text-[14.5px] font-medium text-foreground whitespace-nowrap tabular-nums">
                  {fmt(Number(it.quantity) * Number(it.unit_price))}
                </p>
              </div>
            ))}
          </div>

          {optionalItems.length > 0 && (
            <div className="px-6 sm:px-7 pt-5 pb-2 border-t border-border/60 bg-amber-50/30">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <h3 className="text-xs uppercase tracking-[0.14em] font-semibold text-amber-800">Enhance your package</h3>
              </div>
              <p className="text-xs text-amber-700/80 mb-3">Tick anything below to add it to your total in real time.</p>
              {optionalItems.map(it => (
                <label
                  key={it.id}
                  className={`flex items-center justify-between gap-4 py-3.5 px-3 -mx-3 rounded-lg cursor-pointer transition-colors ${locked ? "cursor-default" : "hover:bg-amber-100/40"}`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <input
                      type="checkbox"
                      checked={it.client_accepted}
                      onChange={() => toggleAddon(it)}
                      disabled={locked}
                      className="w-4 h-4 rounded border-border accent-current"
                      style={{ accentColor: brand }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[14.5px] text-foreground">{it.description}</p>
                      {it.quantity > 1 && (
                        <p className="text-xs text-muted-foreground mt-0.5">{it.quantity} × {fmt(it.unit_price)}</p>
                      )}
                    </div>
                  </div>
                  <p className="text-[14.5px] font-medium text-foreground whitespace-nowrap tabular-nums">
                    +{fmt(Number(it.quantity) * Number(it.unit_price))}
                  </p>
                </label>
              ))}
            </div>
          )}

          {/* Totals */}
          <div className="px-6 sm:px-7 py-5 border-t border-border/60 bg-muted/20">
            <div className="ml-auto max-w-sm space-y-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span><span className="tabular-nums text-foreground">{fmt(liveSubtotal)}</span>
              </div>
              {Number(proposal.tax_rate) > 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax ({proposal.tax_rate}%)</span><span className="tabular-nums text-foreground">{fmt(liveTax)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline pt-3 mt-2 border-t border-border/60">
                <span className="text-sm font-semibold text-foreground">Total</span>
                <span
                  className="text-2xl font-semibold tabular-nums"
                  style={{ color: brand, fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  {fmt(liveTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Terms */}
        {proposal.terms && (
          <section className="bg-background border border-border/70 rounded-xl p-6 sm:p-7 shadow-sm">
            <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-muted-foreground mb-3">Terms &amp; Conditions</h2>
            <div className="text-sm whitespace-pre-wrap leading-relaxed text-foreground/85">{proposal.terms}</div>
          </section>
        )}

        {/* Decision */}
        {locked ? (
          <section className={`rounded-xl p-7 text-center border ${
            proposal.status === "approved"
              ? "bg-emerald-50/60 border-emerald-200"
              : proposal.status === "declined"
              ? "bg-rose-50/60 border-rose-200"
              : "bg-muted border-border"
          }`}>
            {proposal.status === "approved" ? (
              <>
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
                <p className="font-semibold text-foreground">Approved by {proposal.approved_by_name || "client"}</p>
                <p className="text-xs text-muted-foreground mt-1">We'll be in touch with next steps shortly.</p>
              </>
            ) : proposal.status === "declined" ? (
              <>
                <XCircle className="w-10 h-10 text-rose-500 mx-auto mb-2" />
                <p className="font-semibold text-foreground">Response received</p>
                <p className="text-xs text-muted-foreground mt-1">Thank you for letting us know.</p>
              </>
            ) : (
              <p className="text-muted-foreground">This proposal has expired.</p>
            )}
          </section>
        ) : !decision ? (
          <section className="bg-background border border-border/70 rounded-xl p-6 sm:p-7 shadow-sm">
            <h3 className="text-base font-semibold mb-1 text-foreground">Ready to move forward?</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Approving signs this proposal digitally and locks in your selections.
            </p>
            <div className="flex gap-3 flex-col sm:flex-row">
              <Button
                onClick={() => setDecision("approve")}
                className="flex-1 gap-2 text-white h-11 font-semibold tracking-tight"
                style={{ background: brand }}
              >
                <CheckCircle2 className="w-4 h-4" /> Approve &amp; Sign
              </Button>
              <Button
                onClick={() => setDecision("decline")}
                variant="outline"
                className="flex-1 gap-2 h-11"
              >
                <XCircle className="w-4 h-4" /> Decline
              </Button>
            </div>
          </section>
        ) : (
          <section className="bg-background border-2 rounded-xl p-6 sm:p-7 shadow-sm space-y-4" style={{ borderColor: decision === "approve" ? brand : undefined }}>
            <div>
              <h3 className="text-base font-semibold text-foreground">
                {decision === "approve" ? "Approve & sign this proposal" : "Decline this proposal"}
              </h3>
              {decision === "approve" && (
                <p className="text-xs text-muted-foreground mt-1">By typing your full name you electronically sign and accept this proposal.</p>
              )}
            </div>
            {decision === "approve" && (
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Your full name</label>
                <Input
                  placeholder="e.g. Jane Doe"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{ fontSize: 16 }}
                  className="h-11"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                {decision === "approve" ? "Comments (optional)" : "Reason (optional)"}
              </label>
              <Textarea
                placeholder={decision === "approve" ? "Anything you'd like us to know…" : "Help us understand"}
                value={reason}
                onChange={e => setReason(e.target.value)}
                rows={3}
                style={{ fontSize: 16 }}
              />
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <Button variant="ghost" onClick={() => setDecision(null)}>Back</Button>
              <Button
                onClick={submit}
                disabled={submitting}
                className={decision === "approve" ? "text-white gap-2" : "gap-2"}
                style={decision === "approve" ? { background: brand } : undefined}
                variant={decision === "approve" ? "default" : "destructive"}
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm {decision === "approve" ? "Approval" : "Decline"}
              </Button>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-background mt-12">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 py-7">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div className="flex items-center gap-3">
              {(org?.monogram_url || org?.logo_url) && (
                <img
                  src={org.monogram_url || org.logo_url}
                  alt={org.name}
                  className="h-8 w-auto object-contain opacity-80"
                />
              )}
              <div className="text-xs text-muted-foreground leading-relaxed">
                <p className="font-medium text-foreground">{org?.name}</p>
                {org?.mailing_address && <p>{org.mailing_address}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {org?.contact_email && (
                <a href={`mailto:${org.contact_email}`} className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                  <Mail className="w-3.5 h-3.5" /> {org.contact_email}
                </a>
              )}
              {org?.contact_phone && (
                <a href={`tel:${org.contact_phone}`} className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                  <Phone className="w-3.5 h-3.5" /> {org.contact_phone}
                </a>
              )}
              {org?.social_website && (
                <a href={org.social_website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                  <Globe className="w-3.5 h-3.5" /> Website
                </a>
              )}
            </div>
          </div>
        </div>
        {org?.footer_image_url && (
          <img src={org.footer_image_url} alt="" className="w-full max-h-24 object-cover opacity-90" />
        )}
      </footer>
    </div>
  );
};

export default PublicProposal;
