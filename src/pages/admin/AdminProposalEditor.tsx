import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgCurrency } from "@/hooks/useOrgCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Loader2, Plus, Trash2, Send, ArrowLeft, ExternalLink, Copy, ArrowRight, Calendar } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface LineItem {
  id?: string;
  sort_order: number;
  description: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  is_optional: boolean;
  client_accepted: boolean;
  _new?: boolean;
}

interface ContactOpt { id: string; first_name: string; last_name: string; email: string | null }

const AdminProposalEditor = () => {
  const { proposalId } = useParams<{ proposalId: string }>();
  const navigate = useNavigate();
  const { format: fmt, currency } = useOrgCurrency();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [contacts, setContacts] = useState<ContactOpt[]>([]);

  const [form, setForm] = useState({
    title: "",
    contact_id: "" as string | "",
    cover_note: "",
    terms: "",
    tax_rate: 0,
    expires_at: "" as string | "",
    status: "draft",
    public_token: "",
    converted_event_id: null as string | null,
    org_id: "",
  });
  const [items, setItems] = useState<LineItem[]>([]);

  useEffect(() => {
    if (!proposalId) return;
    (async () => {
      const { data: p, error } = await supabase.from("proposals" as any).select("*").eq("id", proposalId).single();
      if (error) { toast.error(error.message); return; }
      const pp: any = p;
      setForm({
        title: pp.title || "",
        contact_id: pp.contact_id || "",
        cover_note: pp.cover_note || "",
        terms: pp.terms || "",
        tax_rate: Number(pp.tax_rate || 0),
        expires_at: pp.expires_at ? pp.expires_at.slice(0, 10) : "",
        status: pp.status,
        public_token: pp.public_token,
        converted_event_id: pp.converted_event_id,
        org_id: pp.org_id,
      });
      const { data: li } = await supabase.from("proposal_line_items" as any).select("*").eq("proposal_id", proposalId).order("sort_order");
      setItems(((li as any) || []).map((r: any) => ({
        id: r.id, sort_order: r.sort_order, description: r.description,
        quantity: Number(r.quantity), unit_price: Number(r.unit_price), subtotal: Number(r.subtotal),
        is_optional: r.is_optional, client_accepted: r.client_accepted,
      })));

      const { data: cs } = await supabase.from("clients").select("id, first_name, last_name, email").eq("org_id", pp.org_id).order("first_name");
      setContacts((cs as any) || []);
      setLoading(false);
    })();
  }, [proposalId]);

  const subtotal = useMemo(
    () => items.filter(i => !i.is_optional || i.client_accepted).reduce((s, i) => s + i.quantity * i.unit_price, 0),
    [items]
  );
  const taxAmt = useMemo(() => subtotal * (form.tax_rate / 100), [subtotal, form.tax_rate]);
  const total = subtotal + taxAmt;

  const addItem = (optional = false) => {
    setItems(prev => [...prev, {
      sort_order: prev.length,
      description: "",
      quantity: 1,
      unit_price: 0,
      subtotal: 0,
      is_optional: optional,
      client_accepted: !optional ? true : false,
      _new: true,
    }]);
  };

  const updateItem = (idx: number, patch: Partial<LineItem>) => {
    setItems(prev => prev.map((it, i) => i === idx ? { ...it, ...patch, subtotal: (patch.quantity ?? it.quantity) * (patch.unit_price ?? it.unit_price) } : it));
  };

  const removeItem = (idx: number) => {
    setItems(prev => prev.filter((_, i) => i !== idx));
  };

  const save = async () => {
    if (!proposalId) return;
    setSaving(true);
    const { error } = await supabase.from("proposals" as any).update({
      title: form.title || "Untitled Proposal",
      contact_id: form.contact_id || null,
      cover_note: form.cover_note,
      terms: form.terms,
      tax_rate: form.tax_rate,
      expires_at: form.expires_at || null,
      subtotal,
      total,
    }).eq("id", proposalId);

    if (error) { toast.error(error.message); setSaving(false); return; }

    // Resync line items: delete removed, upsert remaining
    const { data: existing } = await supabase.from("proposal_line_items" as any).select("id").eq("proposal_id", proposalId);
    const existingIds = ((existing as any) || []).map((r: any) => r.id);
    const keptIds = items.filter(i => i.id).map(i => i.id);
    const toDelete = existingIds.filter((id: string) => !keptIds.includes(id));
    if (toDelete.length) await supabase.from("proposal_line_items" as any).delete().in("id", toDelete);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const payload = {
        proposal_id: proposalId,
        sort_order: i,
        description: it.description,
        quantity: it.quantity,
        unit_price: it.unit_price,
        subtotal: it.quantity * it.unit_price,
        is_optional: it.is_optional,
        client_accepted: it.client_accepted,
      };
      if (it.id) {
        await supabase.from("proposal_line_items" as any).update(payload).eq("id", it.id);
      } else {
        await supabase.from("proposal_line_items" as any).insert(payload);
      }
    }
    setSaving(false);
    toast.success("Saved");
  };

  const sendToContact = async () => {
    if (!form.contact_id) return toast.error("Attach a contact first");
    await save();
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke("send-proposal", { body: { proposal_id: proposalId } });
      if (error) throw error;
      toast.success("Proposal sent to contact");
      // refresh status
      const { data } = await supabase.from("proposals" as any).select("status, sent_at, public_token").eq("id", proposalId).single();
      setForm(prev => ({ ...prev, status: (data as any).status, public_token: (data as any).public_token }));
    } catch (e: any) {
      toast.error(e.message || "Failed to send");
    }
    setSending(false);
  };

  const copyLink = () => {
    const url = `${window.location.origin}/p/${form.public_token}`;
    navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };

  const convertToEvent = () => {
    if (form.status !== "approved") {
      if (!confirm("Proposal isn't approved yet. Convert anyway?")) return;
    }
    navigate(`/admin/events?from_proposal=${proposalId}`);
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  const locked = form.status === "approved" || form.status === "declined";

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <button onClick={() => navigate("/admin/payments")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> Back to Accounting
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={cn("text-[10px] uppercase tracking-wider font-semibold px-2 py-1 rounded-full",
            form.status === "approved" ? "bg-green-100 text-green-700" :
            form.status === "declined" ? "bg-red-100 text-red-700" :
            form.status === "sent" || form.status === "viewed" ? "bg-blue-100 text-blue-700" :
            "bg-muted text-muted-foreground"
          )}>{form.status}</span>
          {form.public_token && form.status !== "draft" && (
            <>
              <Button size="sm" variant="outline" onClick={copyLink} className="gap-1"><Copy className="w-3.5 h-3.5" /> Copy link</Button>
              <a href={`/p/${form.public_token}`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="outline" className="gap-1"><ExternalLink className="w-3.5 h-3.5" /> Preview</Button>
              </a>
            </>
          )}
          <Button size="sm" variant="outline" onClick={save} disabled={saving || locked}>
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />} Save Draft
          </Button>
          <Button size="sm" onClick={sendToContact} disabled={sending || !form.contact_id || locked} className="gap-1">
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {form.status === "draft" ? "Send to Contact" : "Resend"}
          </Button>
          {form.status === "approved" && !form.converted_event_id && (
            <Button size="sm" onClick={convertToEvent} className="gap-1 bg-green-600 hover:bg-green-700 text-white">
              <ArrowRight className="w-3.5 h-3.5" /> Create Event
            </Button>
          )}
          {form.converted_event_id && (
            <Link to={`/admin/events/${form.converted_event_id}`}>
              <Button size="sm" variant="outline" className="gap-1">View Event</Button>
            </Link>
          )}
        </div>
      </div>

      <div className="space-y-5">
        <section className="bg-background border border-border rounded-md p-5 space-y-4">
          <Input
            placeholder="Proposal title"
            value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })}
            className="text-lg font-medium"
            style={{ fontSize: 18 }}
            disabled={locked}
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Contact *</label>
              <select
                value={form.contact_id}
                onChange={e => setForm({ ...form, contact_id: e.target.value })}
                disabled={locked}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">— Select contact —</option>
                {contacts.map(c => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}{c.email ? ` · ${c.email}` : ""}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block flex items-center gap-1"><Calendar className="w-3 h-3" /> Expires</label>
              <Input type="date" value={form.expires_at} onChange={e => setForm({ ...form, expires_at: e.target.value })} disabled={locked} />
            </div>
          </div>
        </section>

        <section className="bg-background border border-border rounded-md p-5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 block">Cover Note</label>
          <Textarea
            value={form.cover_note}
            onChange={e => setForm({ ...form, cover_note: e.target.value })}
            placeholder="Hi! Here's a custom proposal we put together for you…"
            rows={4}
            disabled={locked}
          />
        </section>

        <section className="bg-background border border-border rounded-md p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Line Items</h3>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => addItem(false)} disabled={locked} className="gap-1"><Plus className="w-3.5 h-3.5" /> Item</Button>
              <Button size="sm" variant="outline" onClick={() => addItem(true)} disabled={locked} className="gap-1"><Plus className="w-3.5 h-3.5" /> Optional add-on</Button>
            </div>
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No items yet. Add line items or upsell add-ons.</p>
          ) : (
            <div className="space-y-2">
              {items.map((it, idx) => (
                <div key={it.id || idx} className={cn("grid grid-cols-12 gap-2 items-center p-2 rounded-md border", it.is_optional ? "bg-amber-50/30 border-amber-200" : "border-border")}>
                  <Input className="col-span-6" placeholder="Description" value={it.description} onChange={e => updateItem(idx, { description: e.target.value })} disabled={locked} />
                  <Input className="col-span-1" type="number" min="0" step="1" value={it.quantity} onChange={e => updateItem(idx, { quantity: Number(e.target.value) })} disabled={locked} />
                  <Input className="col-span-2" type="number" min="0" step="0.01" value={it.unit_price} onChange={e => updateItem(idx, { unit_price: Number(e.target.value) })} disabled={locked} />
                  <div className="col-span-2 text-right text-sm font-medium">{fmt(it.quantity * it.unit_price, { showCode: false })}</div>
                  <button onClick={() => removeItem(idx)} disabled={locked} className="col-span-1 justify-self-end text-muted-foreground hover:text-destructive disabled:opacity-30">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  {it.is_optional && (
                    <div className="col-span-12 text-[10px] uppercase tracking-wider text-amber-700 font-semibold">Optional add-on · Client can toggle on/off</div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-border mt-4 pt-4 space-y-1 text-sm max-w-xs ml-auto">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{fmt(subtotal, { showCode: false })}</span></div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground flex items-center gap-2">Tax
                <Input type="number" className="h-7 w-16 text-xs" value={form.tax_rate} onChange={e => setForm({ ...form, tax_rate: Number(e.target.value) })} disabled={locked} />%
              </span>
              <span>{fmt(taxAmt, { showCode: false })}</span>
            </div>
            <div className="flex justify-between font-bold text-base pt-1 border-t border-border">
              <span>Total</span><span>{fmt(total)}</span>
            </div>
          </div>
        </section>

        <section className="bg-background border border-border rounded-md p-5">
          <label className="text-xs uppercase tracking-wider text-muted-foreground font-semibold mb-2 block">Terms</label>
          <Textarea value={form.terms} onChange={e => setForm({ ...form, terms: e.target.value })} placeholder="Payment terms, cancellation policy, etc." rows={4} disabled={locked} />
        </section>
      </div>
    </div>
  );
};

export default AdminProposalEditor;
