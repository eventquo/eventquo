import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgCurrency } from "@/hooks/useOrgCurrency";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Loader2, Plus, Trash2, Send, ArrowLeft, ExternalLink, Copy, ArrowRight,
  Calendar, FileSignature, Sparkles, GripVertical, User2, Package, ScrollText,
  Check, ChevronsUpDown,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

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

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
  viewed: "bg-purple-50 text-purple-700 ring-1 ring-purple-200",
  approved: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  declined: "bg-rose-50 text-rose-700 ring-1 ring-rose-200",
  expired: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
};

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
    () => items.filter(i => !i.is_optional).reduce((s, i) => s + i.quantity * i.unit_price, 0),
    [items]
  );
  const optionalTotal = useMemo(
    () => items.filter(i => i.is_optional).reduce((s, i) => s + i.quantity * i.unit_price, 0),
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
      tax_rate: form.tax_rate,
      expires_at: form.expires_at || null,
      subtotal,
      total,
    }).eq("id", proposalId);

    if (error) { toast.error(error.message); setSaving(false); return; }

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
    <div className="pt-4 sm:pt-6">

      {/* Header bar — matches sidebar logo height */}
      <div className="h-[65px] bg-background border border-border/60 rounded-xl px-4 sm:px-5 flex items-center justify-between gap-3 mb-6 max-w-7xl mx-auto">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={() => navigate("/admin/payments?tab=proposals")} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground shrink-0">
            <ArrowLeft className="w-4 h-4" /> Proposals
          </button>
          <div className="h-5 w-px bg-border" />
          <div className="flex items-center gap-2 min-w-0">
            <FileSignature className="w-4 h-4 text-muted-foreground shrink-0" />
            <p className="text-sm font-medium truncate">{form.title || "Untitled Proposal"}</p>
            <span className={cn("text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full shrink-0", STATUS_STYLES[form.status] || STATUS_STYLES.draft)}>
              {form.status}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {form.public_token && form.status !== "draft" && (
            <>
              <Button size="sm" variant="ghost" onClick={copyLink} className="gap-1.5 h-8"><Copy className="w-3.5 h-3.5" /> Copy link</Button>
              <a href={`/p/${form.public_token}`} target="_blank" rel="noreferrer">
                <Button size="sm" variant="ghost" className="gap-1.5 h-8"><ExternalLink className="w-3.5 h-3.5" /> Preview</Button>
              </a>
              <div className="h-5 w-px bg-border" />
            </>
          )}
          <Button size="sm" variant="outline" onClick={save} disabled={saving || locked} className="h-8">
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />} Save
          </Button>
          <Button size="sm" onClick={sendToContact} disabled={sending || !form.contact_id || locked} className="gap-1.5 h-8">
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {form.status === "draft" ? "Send to Contact" : "Resend"}
          </Button>
          {form.status === "approved" && !form.converted_event_id && (
            <Button size="sm" onClick={convertToEvent} className="gap-1.5 h-8 bg-emerald-600 hover:bg-emerald-700 text-white">
              <ArrowRight className="w-3.5 h-3.5" /> Create Event
            </Button>
          )}
          {form.converted_event_id && (
            <Link to={`/admin/events/${form.converted_event_id}`}>
              <Button size="sm" variant="outline" className="gap-1.5 h-8">View Event</Button>
            </Link>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto pb-10 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">

        {/* Main column */}
        <div className="space-y-5 min-w-0">
          {/* Title + meta */}
          <section className="bg-card border border-border/70 rounded-xl p-6 shadow-sm">
            <Input
              placeholder="Proposal title (shown to client)"
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              className="text-xl font-semibold border-0 px-0 focus-visible:ring-0 shadow-none h-auto py-1 mb-4"
              style={{ fontSize: 22 }}
              disabled={locked}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5 flex items-center gap-1.5"><User2 className="w-3 h-3" /> Recipient</label>
                <ContactCombobox
                  contacts={contacts}
                  value={form.contact_id}
                  onChange={(id) => setForm({ ...form, contact_id: id })}
                  disabled={locked}
                />
              </div>
              <div>
                <label className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-1.5 flex items-center gap-1.5"><Calendar className="w-3 h-3" /> Valid until</label>
                <Input type="date" value={form.expires_at} onChange={e => setForm({ ...form, expires_at: e.target.value })} disabled={locked} />
              </div>
            </div>
          </section>

          {/* Cover note */}
          <section className="bg-card border border-border/70 rounded-xl p-6 shadow-sm">
            <h3 className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold mb-2.5 flex items-center gap-1.5">
              <ScrollText className="w-3 h-3" /> Cover Note
            </h3>
            <Textarea
              value={form.cover_note}
              onChange={e => setForm({ ...form, cover_note: e.target.value })}
              placeholder="Hi! Here's a custom proposal we've put together for you…"
              rows={4}
              disabled={locked}
              className="resize-none"
            />
          </section>

          {/* Line items */}
          <section className="bg-card border border-border/70 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1.5">
                <Package className="w-3 h-3" /> Package & Add-ons
              </h3>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => addItem(false)} disabled={locked} className="gap-1 h-8"><Plus className="w-3.5 h-3.5" /> Line item</Button>
                <Button size="sm" variant="outline" onClick={() => addItem(true)} disabled={locked} className="gap-1 h-8 border-amber-200 text-amber-800 hover:bg-amber-50">
                  <Sparkles className="w-3.5 h-3.5" /> Optional add-on
                </Button>
              </div>
            </div>

            <div className="px-6 py-4">
              {items.length === 0 ? (
                <div className="text-center py-10 border-2 border-dashed border-border/60 rounded-lg">
                  <Package className="w-7 h-7 text-muted-foreground/40 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Add the services and products included in this proposal.</p>
                </div>
              ) : (
                <>
                  {/* Column headers */}
                  <div className="hidden sm:grid grid-cols-12 gap-2 px-2 pb-1.5 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                    <div className="col-span-6">Description</div>
                    <div className="col-span-1 text-center">Qty</div>
                    <div className="col-span-2 text-right">Price</div>
                    <div className="col-span-2 text-right">Amount</div>
                  </div>
                  <div className="space-y-1.5">
                    {items.map((it, idx) => (
                      <div
                        key={it.id || idx}
                        className={cn(
                          "group grid grid-cols-12 gap-2 items-center p-2 rounded-lg border transition-colors",
                          it.is_optional
                            ? "bg-amber-50/40 border-amber-200/70"
                            : "bg-background border-border/60 hover:border-border"
                        )}
                      >
                        <div className="col-span-12 sm:col-span-6 flex items-center gap-1.5 min-w-0">
                          <GripVertical className="w-3.5 h-3.5 text-muted-foreground/30 shrink-0 hidden sm:block" />
                          <Input
                            placeholder={it.is_optional ? "Optional add-on (client can toggle)" : "Service or product"}
                            value={it.description}
                            onChange={e => updateItem(idx, { description: e.target.value })}
                            disabled={locked}
                            className="border-0 shadow-none focus-visible:ring-1 h-9 px-2 bg-transparent"
                          />
                        </div>
                        <Input
                          className="col-span-3 sm:col-span-1 text-center h-9"
                          type="number" min="0" step="1"
                          value={it.quantity}
                          onChange={e => updateItem(idx, { quantity: Number(e.target.value) })}
                          disabled={locked}
                        />
                        <Input
                          className="col-span-4 sm:col-span-2 text-right h-9 tabular-nums"
                          type="number" min="0" step="0.01"
                          value={it.unit_price}
                          onChange={e => updateItem(idx, { unit_price: Number(e.target.value) })}
                          disabled={locked}
                        />
                        <div className="col-span-4 sm:col-span-2 text-right text-sm font-semibold tabular-nums pr-1">
                          {fmt(it.quantity * it.unit_price, { showCode: false })}
                        </div>
                        <button
                          onClick={() => removeItem(idx)}
                          disabled={locked}
                          className="col-span-1 justify-self-end text-muted-foreground/40 hover:text-destructive disabled:opacity-30 transition-colors"
                          aria-label="Remove line"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        {it.is_optional && (
                          <div className="col-span-12 px-2 text-[10px] uppercase tracking-wider text-amber-700 font-semibold inline-flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5" /> Optional · Client can toggle on/off
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>

        </div>

        {/* Sticky summary sidebar */}
        <aside className="lg:sticky lg:top-[133px] h-fit space-y-4">
          <div className="bg-card border border-border/70 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3 border-b border-border/60 bg-muted/30">
              <h3 className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Summary</h3>
            </div>
            <div className="p-5 space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span><span className="tabular-nums text-foreground">{fmt(subtotal, { showCode: false })}</span>
              </div>
              <div className="flex justify-between items-center text-muted-foreground">
                <span className="flex items-center gap-2">Tax
                  <Input
                    type="number"
                    className="h-7 w-14 text-xs px-1.5 text-center"
                    value={form.tax_rate}
                    onChange={e => setForm({ ...form, tax_rate: Number(e.target.value) })}
                    disabled={locked}
                  />%
                </span>
                <span className="tabular-nums text-foreground">{fmt(taxAmt, { showCode: false })}</span>
              </div>
              <div className="flex justify-between items-baseline pt-3 mt-1 border-t border-border/60">
                <span className="text-sm font-semibold">Total</span>
                <span className="text-xl font-semibold tabular-nums">{fmt(total)}</span>
              </div>
              {optionalTotal > 0 && (
                <p className="text-[11px] text-amber-700 pt-2 flex items-start gap-1.5">
                  <Sparkles className="w-3 h-3 mt-0.5 shrink-0" />
                  + up to {fmt(optionalTotal, { showCode: false })} in optional add-ons
                </p>
              )}
            </div>
          </div>

          {/* Tips card */}
          <div className="bg-gradient-to-br from-muted/40 to-background border border-border/60 rounded-xl p-4 text-xs text-muted-foreground space-y-1.5">
            <p className="font-semibold text-foreground text-[13px]">Workflow</p>
            <p>1. Draft your proposal with line items.</p>
            <p>2. Send to contact via email + public link.</p>
            <p>3. Client approves & signs digitally.</p>
            <p>4. Convert into an event in one click.</p>
          </div>
        </aside>
      </div>
    </div>
  );
};

function ContactCombobox({ contacts, value, onChange, disabled }: { contacts: ContactOpt[]; value: string; onChange: (id: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const selected = contacts.find(c => c.id === value);
  const label = selected ? `${selected.first_name} ${selected.last_name}${selected.email ? ` · ${selected.email}` : ""}` : "— Select contact —";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm flex items-center justify-between gap-2 disabled:opacity-50"
        >
          <span className={cn("truncate text-left", !selected && "text-muted-foreground")}>{label}</span>
          <ChevronsUpDown className="w-4 h-4 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-[--radix-popover-trigger-width]" align="start">
        <Command
          filter={(val, search) => {
            return val.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
          }}
        >
          <CommandInput placeholder="Search contacts…" />
          <CommandList>
            <CommandEmpty>No contacts found.</CommandEmpty>
            <CommandGroup>
              {contacts.map(c => {
                const text = `${c.first_name} ${c.last_name} ${c.email ?? ""}`.trim();
                return (
                  <CommandItem
                    key={c.id}
                    value={text}
                    onSelect={() => { onChange(c.id); setOpen(false); }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", value === c.id ? "opacity-100" : "opacity-0")} />
                    <span className="truncate">{c.first_name} {c.last_name}{c.email ? <span className="text-muted-foreground"> · {c.email}</span> : null}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export default AdminProposalEditor;
