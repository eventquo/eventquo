import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Plus, ArrowLeft, MapPin, Calendar, Pencil, Loader2, Send, Phone, Mail, MessageSquare, FileText, Trash2, CreditCard, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { formatPhone } from "@/lib/utils";
import AddTripDialog from "@/components/admin/AddTripDialog";
import ClientPayments from "@/components/admin/ClientPayments";

const CLIENT_TYPES = [
  { value: "lead", label: "Lead" },
  { value: "booked", label: "Booked" },
  { value: "current", label: "Current Contact" },
  { value: "past", label: "Past Contact" },
] as const;

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  client_type: string;
}

interface Trip {
  id: string;
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  package_type: string | null;
}

const COMM_TYPES = [
  { value: "call", label: "Phone Call", icon: Phone },
  { value: "email", label: "Email", icon: Mail },
  { value: "text", label: "Text", icon: MessageSquare },
  { value: "other", label: "Other", icon: FileText },
] as const;

interface ClientNote {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  comm_type: string;
  subject: string | null;
}

const AdminClientDetail = () => {
  const { clientId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [client, setClient] = useState<Client | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [showAddTrip, setShowAddTrip] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ first_name: "", last_name: "", email: "", phone: "", notes: "", client_type: "lead" });
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);

  // Stripe card on file
  const [hasStripeKey, setHasStripeKey] = useState(false);
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  // Manual card on file (for vendor bookings) - stored on first trip
  const [showManualCard, setShowManualCard] = useState(false);
  const [showManualCardNumbers, setShowManualCardNumbers] = useState(false);
  const [manualCardForm, setManualCardForm] = useState({ card_holder_name: "", card_number: "", card_expiry: "", card_cvv: "" });
  const [savingManualCard, setSavingManualCard] = useState(false);
  const [manualCardTrip, setManualCardTrip] = useState<{ id: string; card_holder_name?: string; card_number_encrypted?: string; card_expiry?: string; card_cvv_encrypted?: string } | null>(null);

  const fetchData = async () => {
    if (!clientId) return;
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (c) {
      setClient(c as unknown as Client);
      // Mark as read if not already
      if (!(c as any).is_read) {
        await supabase.from("clients").update({ is_read: true } as any).eq("id", clientId);
      }
    }
    // Fetch trips where this contact is the primary client
    const { data: primaryTrips } = await supabase.from("trips").select("*").eq("client_id", clientId).order("start_date", { ascending: false });
    // Fetch trips where this contact is an associated contact via trip_clients
    const { data: linkedRows } = await supabase.from("trip_clients").select("trip_id").eq("client_id", clientId);
    const linkedTripIds = (linkedRows || []).map((r) => r.trip_id);
    let associatedTrips: any[] = [];
    if (linkedTripIds.length > 0) {
      const { data: at } = await supabase.from("trips").select("*").in("id", linkedTripIds);
      associatedTrips = at || [];
    }
    // Merge and deduplicate
    const allTrips = [...(primaryTrips || []), ...associatedTrips];
    const seen = new Set<string>();
    const deduped = allTrips.filter((t) => { if (seen.has(t.id)) return false; seen.add(t.id); return true; });
    deduped.sort((a, b) => (b.start_date || "").localeCompare(a.start_date || ""));
    setTrips(deduped as Trip[]);
    // Find first trip with manual card data
    const tripWithCard = (deduped as any[])?.find((tr: any) => tr.card_number_encrypted);
    setManualCardTrip(tripWithCard ? { id: tripWithCard.id, card_holder_name: tripWithCard.card_holder_name, card_number_encrypted: tripWithCard.card_number_encrypted, card_expiry: tripWithCard.card_expiry, card_cvv_encrypted: tripWithCard.card_cvv_encrypted } : (deduped.length > 0 ? { id: (deduped as any[])[0].id } : null));
    const { data: cc } = await supabase.from("client_comments").select("*").eq("client_id", clientId).order("created_at", { ascending: false });
    setNotes((cc as ClientNote[]) || []);
  };

  const fetchCardInfo = async (cId: string) => {
    setLoadingCard(true);
    try {
      // Check if org has a Stripe key first
      const { data: keyData } = await supabase.from("org_stripe_keys").select("id").limit(1);
      if (!keyData || keyData.length === 0) {
        setHasStripeKey(false);
        setLoadingCard(false);
        return;
      }
      setHasStripeKey(true);
      const { data, error } = await supabase.functions.invoke("get-card-info", {
        body: { client_id: cId },
      });
      if (!error && data) setCardInfo(data);
    } catch (e) {
      console.error("Failed to fetch card info:", e);
    }
    setLoadingCard(false);
  };

  const handleSaveCard = async () => {
    if (!clientId) return;
    setLoadingCard(true);
    try {
      const { data, error } = await supabase.functions.invoke("save-card", {
        body: { client_id: clientId },
      });
      if (error) throw error;
      if (data?.url) window.open(data.url, "_blank");
    } catch (e: any) {
      toast.error(e.message || "Failed to initiate card setup");
    }
    setLoadingCard(false);
  };

  useEffect(() => { fetchData(); }, [clientId]);
  useEffect(() => { if (clientId) fetchCardInfo(clientId); }, [clientId]);

  const addNote = async () => {
    if (!noteForm.content.trim() || !clientId || !user) return;
    setPostingNote(true);
    const { error } = await supabase.from("client_comments").insert({
      client_id: clientId,
      user_id: user.id,
      content: noteForm.content.trim(),
      comm_type: noteForm.comm_type as any,
      subject: noteForm.subject.trim() || null,
    } as any);
    setPostingNote(false);
    if (error) { toast.error("Failed to add note"); return; }
    setNoteForm({ content: "", comm_type: "other", subject: "" });
    setShowAddNote(false);
    fetchData();
  };

  const deleteNote = async (id: string) => {
    const { error } = await supabase.from("client_comments").delete().eq("id", id);
    if (error) { toast.error("Failed to delete note"); return; }
    fetchData();
  };

  const openEdit = () => {
    if (!client) return;
    setEditForm({
      first_name: client.first_name,
      last_name: client.last_name,
      email: client.email || "",
      phone: client.phone || "",
      notes: client.notes || "",
      client_type: client.client_type || "lead",
    });
    setShowEdit(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return;
    setSaving(true);
    const { error } = await supabase.from("clients").update({
      first_name: editForm.first_name.trim(),
      last_name: editForm.last_name.trim(),
      email: editForm.email.trim() || null,
      phone: editForm.phone.trim() || null,
      notes: editForm.notes.trim() || null,
      client_type: editForm.client_type as any,
    }).eq("id", clientId);
    setSaving(false);
    if (error) {
      toast.error("Failed to update contact");
    } else {
      toast.success("Contact updated");
      setShowEdit(false);
      fetchData();
    }
  };

  const typeLabel = CLIENT_TYPES.find(t => t.value === client?.client_type)?.label || client?.client_type;

  if (!client) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <Link to="/admin/clients" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Contacts
      </Link>

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-serif font-medium text-foreground mb-1">
              {client.first_name} {client.last_name}
            </h1>
            <span className="inline-block text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground mb-2">
              {typeLabel}
            </span>
            <div className="text-sm text-muted-foreground font-sans space-y-0.5">
              {client.email && <p>{client.email}</p>}
              {client.phone && <p>{formatPhone(client.phone)}</p>}
              {client.notes && <p className="mt-2 italic">{client.notes}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap justify-end ml-auto">
            {client.email && (
              <button
                className="w-10 h-10 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-md hover:bg-blue-600 transition-colors md:w-auto md:h-auto md:rounded-md md:bg-transparent md:text-foreground md:border md:border-input md:px-3 md:py-1.5 md:shadow-none md:hover:bg-accent md:hover:text-accent-foreground md:gap-2 md:inline-flex md:text-sm md:font-medium"
                onClick={() => {
                  window.open(`mailto:${client.email}`, "_blank");
                  if (window.confirm("Log this email to the contact's notes?")) {
                    if (!user) return;
                    supabase.from("client_comments").insert({
                      client_id: clientId!,
                      user_id: user.id,
                      content: `Sent email to ${client.email}`,
                      comm_type: "email" as any,
                      subject: null,
                    } as any).then(() => fetchData());
                  }
                }}
              >
                <Mail className="w-5 h-5 md:w-4 md:h-4" />
                <span className="hidden md:inline">Email</span>
              </button>
            )}
            {client.phone && (
              <button
                className="w-10 h-10 rounded-full bg-green-500 text-white flex items-center justify-center shadow-md hover:bg-green-600 transition-colors md:w-auto md:h-auto md:rounded-md md:bg-transparent md:text-foreground md:border md:border-input md:px-3 md:py-1.5 md:shadow-none md:hover:bg-accent md:hover:text-accent-foreground md:gap-2 md:inline-flex md:text-sm md:font-medium"
                onClick={() => {
                  window.open(`sms:${client.phone}`, "_blank");
                  if (window.confirm("Log this text to the contact's notes?")) {
                    if (!user) return;
                    supabase.from("client_comments").insert({
                      client_id: clientId!,
                      user_id: user.id,
                      content: `Sent text to ${formatPhone(client.phone)}`,
                      comm_type: "text" as any,
                      subject: null,
                    } as any).then(() => fetchData());
                  }
                }}
              >
                <MessageSquare className="w-5 h-5 md:w-4 md:h-4" />
                <span className="hidden md:inline">Text</span>
              </button>
            )}
            {client.phone && (
              <button
                className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md hover:bg-emerald-700 transition-colors md:w-auto md:h-auto md:rounded-md md:bg-transparent md:text-foreground md:border md:border-input md:px-3 md:py-1.5 md:shadow-none md:hover:bg-accent md:hover:text-accent-foreground md:gap-2 md:inline-flex md:text-sm md:font-medium"
                onClick={() => {
                  window.open(`tel:${client.phone}`, "_blank");
                  if (window.confirm("Log this call to the contact's notes?")) {
                    if (!user) return;
                    supabase.from("client_comments").insert({
                      client_id: clientId!,
                      user_id: user.id,
                      content: `Called ${formatPhone(client.phone)}`,
                      comm_type: "call" as any,
                      subject: null,
                    } as any).then(() => fetchData());
                  }
                }}
              >
                <Phone className="w-5 h-5 md:w-4 md:h-4" />
                <span className="hidden md:inline">Call</span>
              </button>
            )}
            <button
              className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-md hover:bg-amber-600 transition-colors md:w-auto md:h-auto md:rounded-md md:bg-transparent md:text-foreground md:border md:border-input md:px-3 md:py-1.5 md:shadow-none md:hover:bg-accent md:hover:text-accent-foreground md:gap-2 md:inline-flex md:text-sm md:font-medium"
              onClick={openEdit}
            >
              <Pencil className="w-5 h-5 md:w-4 md:h-4" />
              <span className="hidden md:inline">Edit</span>
            </button>
            <button
              className="w-10 h-10 rounded-full bg-red-500 text-white flex items-center justify-center shadow-md hover:bg-red-600 transition-colors md:w-auto md:h-auto md:rounded-md md:bg-transparent md:text-destructive md:border md:border-input md:px-3 md:py-1.5 md:shadow-none md:hover:bg-accent md:gap-2 md:inline-flex md:text-sm md:font-medium"
              onClick={async () => {
                if (!window.confirm("Delete this contact and all associated data? This cannot be undone.")) return;
                await supabase.from("clients").delete().eq("id", clientId!);
                toast.success("Contact deleted");
                navigate("/admin");
              }}
            >
              <Trash2 className="w-5 h-5 md:w-4 md:h-4" />
              <span className="hidden md:inline">Delete</span>
            </button>
          </div>
        </div>

      </div>

      {/* Portal Access Toggle */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-accent/10 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-accent" />
            </div>
            <div>
              <h2 className="text-sm font-sans font-semibold text-foreground">Client Portal Access</h2>
              <p className="text-xs text-muted-foreground">Allow this contact to log in and view their events.</p>
            </div>
          </div>
          <Switch
            checked={(client as any).has_portal_access ?? false}
            onCheckedChange={async (checked) => {
              const { error } = await supabase
                .from("clients")
                .update({ has_portal_access: checked } as any)
                .eq("id", clientId!);
              if (error) {
                toast.error("Failed to update portal access");
              } else {
                toast.success(checked ? "Portal access granted" : "Portal access revoked");
                fetchData();
              }
            }}
          />
        </div>
      </div>

      {/* Notes / Communication Log */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5" /> Notes
            {notes.length > 0 && (
              <span className="bg-muted text-muted-foreground text-xs font-semibold px-2 py-0.5 rounded-full">
                {notes.length}
              </span>
            )}
          </h2>
          <Button size="sm" onClick={() => setShowAddNote(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Add Note
          </Button>
        </div>

        {/* Add note form */}
        {showAddNote && (
          <div className="border border-border rounded-sm p-4 mb-4 space-y-3">
            <div className="flex gap-3">
              <Select value={noteForm.comm_type} onValueChange={(v) => setNoteForm({ ...noteForm, comm_type: v })}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMM_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Subject (optional)"
                value={noteForm.subject}
                onChange={(e) => setNoteForm({ ...noteForm, subject: e.target.value })}
                className="flex-1"
              />
            </div>
            <Textarea
              placeholder="Note details…"
              value={noteForm.content}
              onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
              rows={3}
            />
            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => setShowAddNote(false)}>Cancel</Button>
              <Button size="sm" onClick={addNote} disabled={postingNote || !noteForm.content.trim()} className="gap-2">
                {postingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Save Note
              </Button>
            </div>
          </div>
        )}

        {notes.length === 0 && !showAddNote ? (
          <p className="text-muted-foreground text-sm">No notes yet.</p>
        ) : (
          <div className="space-y-2">
            {notes.map((n) => {
              const typeInfo = COMM_TYPES.find(t => t.value === n.comm_type) || COMM_TYPES[3];
              const Icon = typeInfo.icon;
              return (
                <div key={n.id} className="bg-muted rounded-sm px-4 py-3 group">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <Icon className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">{typeInfo.label}</span>
                          {n.subject && <span className="text-sm font-medium text-foreground">— {n.subject}</span>}
                        </div>
                        <p className="text-sm text-foreground mt-1 whitespace-pre-wrap">{n.content}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                    <button onClick={() => deleteNote(n.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Stripe Card on File — only show if org has Stripe key */}
      {hasStripeKey && (
        <div className="bg-background border border-border rounded-sm p-6 mb-6">
          <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2 mb-3">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><CreditCard className="w-4 h-4 text-accent" /></span> Card on File
          </h2>
          {loadingCard ? (
            <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Checking...</p>
          ) : cardInfo?.has_card ? (
            <div className="flex items-center gap-3">
              <span className="text-sm font-mono bg-muted px-3 py-1.5 rounded-sm text-foreground">
                {cardInfo.brand?.toUpperCase()} •••• {cardInfo.last4}
                {cardInfo.exp_month && ` — ${cardInfo.exp_month}/${cardInfo.exp_year}`}
              </span>
              <Button variant="outline" size="sm" onClick={handleSaveCard} disabled={loadingCard}>
                Update Card
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <p className="text-sm text-muted-foreground">No card saved for this contact.</p>
              <Button size="sm" onClick={handleSaveCard} disabled={loadingCard} className="gap-2">
                <CreditCard className="w-3.5 h-3.5" /> Save Card
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Manual Card (Vendor Bookings) */}
      {manualCardTrip && (
        <div className="bg-background border border-border rounded-sm p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10"><CreditCard className="w-4 h-4 text-accent" /></span> Contact Card (Vendor Bookings)
            </h2>
            <div className="flex gap-2">
              {manualCardTrip.card_number_encrypted && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setShowManualCardNumbers(!showManualCardNumbers)} className="gap-2">
                    {showManualCardNumbers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    {showManualCardNumbers ? "Hide" : "Show"}
                  </Button>
                  <Button variant="outline" size="sm" className="gap-2 text-destructive hover:text-destructive" onClick={async () => {
                    await supabase.from("trips").update({
                      card_holder_name: null,
                      card_number_encrypted: null,
                      card_expiry: null,
                      card_cvv_encrypted: null,
                    } as any).eq("id", manualCardTrip.id);
                    toast.success("Card details deleted");
                    fetchData();
                  }}>
                    <Trash2 className="w-4 h-4" /> Delete
                  </Button>
                </>
              )}
              <Button variant="outline" size="sm" onClick={() => {
                setManualCardForm({
                  card_holder_name: manualCardTrip.card_holder_name || "",
                  card_number: manualCardTrip.card_number_encrypted || "",
                  card_expiry: manualCardTrip.card_expiry || "",
                  card_cvv: manualCardTrip.card_cvv_encrypted || "",
                });
                setShowManualCard(true);
              }} className="gap-2">
                <Pencil className="w-4 h-4" /> {manualCardTrip.card_number_encrypted ? "Edit" : "Add Card"}
              </Button>
            </div>
          </div>

          {manualCardTrip.card_number_encrypted ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm font-sans">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Cardholder</p>
                <p className="text-foreground font-medium">{manualCardTrip.card_holder_name || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Card Number</p>
                <p className="text-foreground font-mono font-medium">
                  {showManualCardNumbers ? manualCardTrip.card_number_encrypted : `•••• •••• •••• ${manualCardTrip.card_number_encrypted.slice(-4)}`}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">Expiry</p>
                <p className="text-foreground font-medium">{showManualCardNumbers ? (manualCardTrip.card_expiry || "—") : "••/••"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">CVV</p>
                <p className="text-foreground font-mono font-medium">{showManualCardNumbers ? (manualCardTrip.card_cvv_encrypted || "—") : "•••"}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">No card saved for vendor bookings.</p>
          )}
        </div>
      )}

      {/* Edit Manual Card Dialog */}
      <Dialog open={showManualCard} onOpenChange={setShowManualCard}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Contact Card for Vendor Bookings</DialogTitle>
          </DialogHeader>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!manualCardTrip) return;
            setSavingManualCard(true);
            const { error } = await supabase.from("trips").update({
              card_holder_name: manualCardForm.card_holder_name.trim() || null,
              card_number_encrypted: manualCardForm.card_number.trim() || null,
              card_expiry: manualCardForm.card_expiry.trim() || null,
              card_cvv_encrypted: manualCardForm.card_cvv.trim() || null,
            } as any).eq("id", manualCardTrip.id);
            setSavingManualCard(false);
            if (error) { toast.error("Failed to save card"); return; }
            toast.success("Card saved");
            setShowManualCard(false);
            fetchData();
          }} className="space-y-4">
            <Input placeholder="Cardholder Name" value={manualCardForm.card_holder_name} onChange={(e) => setManualCardForm({ ...manualCardForm, card_holder_name: e.target.value })} />
            <Input placeholder="Card Number" value={manualCardForm.card_number} onChange={(e) => setManualCardForm({ ...manualCardForm, card_number: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="MM/YY" value={manualCardForm.card_expiry} onChange={(e) => setManualCardForm({ ...manualCardForm, card_expiry: e.target.value })} />
              <Input placeholder="CVV" value={manualCardForm.card_cvv} onChange={(e) => setManualCardForm({ ...manualCardForm, card_cvv: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground italic">⚠️ This data is stored for vendor booking purposes only. It will be automatically deleted when the event is marked complete.</p>
            <Button type="submit" disabled={savingManualCard} className="w-full">
              {savingManualCard && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Card
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Payments Section */}
      <ClientPayments clientId={clientId!} />

      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <MapPin className="w-5 h-5" /> Events
            {trips.length > 0 && (
              <span className="bg-muted text-muted-foreground text-xs font-semibold px-2 py-0.5 rounded-full">
                {trips.length}
              </span>
            )}
          </h2>
          <Button size="sm" onClick={() => setShowAddTrip(true)} className="gap-2">
            <Plus className="w-4 h-4" /> New Event
          </Button>
        </div>

        {trips.length === 0 ? (
          <p className="text-muted-foreground text-sm">No events yet.</p>
        ) : (
          <div className="grid gap-3">
            {trips.map((trip) => (
              <Link
                key={trip.id}
                to={`/admin/trips/${trip.id}`}
                className="bg-muted/40 border border-border rounded-sm p-4 hover:border-accent transition-colors block"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-sans font-medium text-foreground">{trip.name}</h3>
                    {trip.destination && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <MapPin className="w-3 h-3" /> {trip.destination}
                      </p>
                    )}
                    {trip.start_date && (
                      <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" /> {trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-background rounded-full text-muted-foreground">
                    {trip.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <AddTripDialog open={showAddTrip} onOpenChange={setShowAddTrip} clientId={clientId!} onCreated={fetchData} />

      {/* Edit Client Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Contact</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="First name" required value={editForm.first_name} onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })} />
              <Input placeholder="Last name" required value={editForm.last_name} onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })} />
            </div>
            <Input type="email" placeholder="Email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            <Input placeholder="Phone" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            <Select value={editForm.client_type} onValueChange={(v) => setEditForm({ ...editForm, client_type: v })}>
              <SelectTrigger>
                <SelectValue placeholder="Client type" />
              </SelectTrigger>
              <SelectContent>
                {CLIENT_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea placeholder="Notes" value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} rows={3} />
            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminClientDetail;
