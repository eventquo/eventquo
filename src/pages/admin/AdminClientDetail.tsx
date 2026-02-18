import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, ArrowLeft, MapPin, Calendar, Pencil, Loader2, Send, Phone, Mail, MessageSquare, FileText, Trash2, CreditCard, Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import AddTripDialog from "@/components/admin/AddTripDialog";

const CLIENT_TYPES = [
  { value: "lead", label: "Lead" },
  { value: "booked", label: "Booked" },
  { value: "current", label: "Current Client" },
  { value: "past", label: "Past Client" },
] as const;

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  client_type: string;
  card_holder_name: string | null;
  card_number_encrypted: string | null;
  card_expiry: string | null;
  card_cvv_encrypted: string | null;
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
  const { user } = useAuth();
  const [client, setClient] = useState<Client | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [showAddTrip, setShowAddTrip] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ first_name: "", last_name: "", email: "", phone: "", notes: "", client_type: "lead" });
  const [cardForm, setCardForm] = useState({ card_holder_name: "", card_number: "", card_expiry: "", card_cvv: "" });
  const [showCardNumbers, setShowCardNumbers] = useState(false);
  const [showEditCard, setShowEditCard] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);

  const fetchData = async () => {
    if (!clientId) return;
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (c) {
      setClient(c as unknown as Client);
    }
    const { data: t } = await supabase.from("trips").select("*").eq("client_id", clientId).order("start_date", { ascending: false });
    setTrips((t as Trip[]) || []);
    const { data: cc } = await supabase.from("client_comments").select("*").eq("client_id", clientId).order("created_at", { ascending: false });
    setNotes((cc as ClientNote[]) || []);
  };

  useEffect(() => { fetchData(); }, [clientId]);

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
      toast.error("Failed to update client");
    } else {
      toast.success("Client updated");
      setShowEdit(false);
      fetchData();
    }
  };

  const typeLabel = CLIENT_TYPES.find(t => t.value === client?.client_type)?.label || client?.client_type;

  if (!client) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <Link to="/admin" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to Clients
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
              {client.phone && <p>{client.phone}</p>}
              {client.notes && <p className="mt-2 italic">{client.notes}</p>}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={openEdit} className="gap-2">
            <Pencil className="w-4 h-4" /> Edit
          </Button>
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

      {/* Card on File for Vendor Bookings */}
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-serif font-medium text-foreground flex items-center gap-2">
            <CreditCard className="w-5 h-5" /> Card on File (Vendor Bookings)
          </h2>
          <div className="flex gap-2">
            {client.card_number_encrypted && (
              <Button variant="outline" size="sm" onClick={() => setShowCardNumbers(!showCardNumbers)} className="gap-2">
                {showCardNumbers ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showCardNumbers ? "Hide" : "Show"}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => {
              setCardForm({
                card_holder_name: client.card_holder_name || "",
                card_number: client.card_number_encrypted || "",
                card_expiry: client.card_expiry || "",
                card_cvv: client.card_cvv_encrypted || "",
              });
              setShowEditCard(true);
            }} className="gap-2">
              <Pencil className="w-4 h-4" /> {client.card_number_encrypted ? "Edit" : "Add Card"}
            </Button>
          </div>
        </div>

        {client.card_number_encrypted ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm font-sans">
            <div>
              <p className="text-xs text-muted-foreground mb-1">Cardholder</p>
              <p className="text-foreground font-medium">{client.card_holder_name || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Card Number</p>
              <p className="text-foreground font-mono font-medium">
                {showCardNumbers ? client.card_number_encrypted : `•••• •••• •••• ${client.card_number_encrypted.slice(-4)}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">Expiry</p>
              <p className="text-foreground font-medium">{showCardNumbers ? (client.card_expiry || "—") : "••/••"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-1">CVV</p>
              <p className="text-foreground font-mono font-medium">{showCardNumbers ? (client.card_cvv_encrypted || "—") : "•••"}</p>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">No card saved yet.</p>
        )}
      </div>

      {/* Edit Card Dialog */}
      <Dialog open={showEditCard} onOpenChange={setShowEditCard}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Card on File</DialogTitle>
          </DialogHeader>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!clientId) return;
            setSavingCard(true);
            const { error } = await supabase.from("clients").update({
              card_holder_name: cardForm.card_holder_name.trim() || null,
              card_number_encrypted: cardForm.card_number.trim() || null,
              card_expiry: cardForm.card_expiry.trim() || null,
              card_cvv_encrypted: cardForm.card_cvv.trim() || null,
            } as any).eq("id", clientId);
            setSavingCard(false);
            if (error) { toast.error("Failed to save card"); return; }
            toast.success("Card saved");
            setShowEditCard(false);
            fetchData();
          }} className="space-y-4">
            <Input placeholder="Cardholder Name" value={cardForm.card_holder_name} onChange={(e) => setCardForm({ ...cardForm, card_holder_name: e.target.value })} />
            <Input placeholder="Card Number" value={cardForm.card_number} onChange={(e) => setCardForm({ ...cardForm, card_number: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="MM/YY" value={cardForm.card_expiry} onChange={(e) => setCardForm({ ...cardForm, card_expiry: e.target.value })} />
              <Input placeholder="CVV" value={cardForm.card_cvv} onChange={(e) => setCardForm({ ...cardForm, card_cvv: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground italic">⚠️ This data is stored for vendor booking purposes only.</p>
            <Button type="submit" disabled={savingCard} className="w-full">
              {savingCard && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Card
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-medium text-foreground">Trips</h2>
        <Button size="sm" onClick={() => setShowAddTrip(true)} className="gap-2">
          <Plus className="w-4 h-4" /> New Trip
        </Button>
      </div>

      {trips.length === 0 ? (
        <p className="text-muted-foreground text-sm">No trips yet.</p>
      ) : (
        <div className="grid gap-4">
          {trips.map((trip) => (
            <Link
              key={trip.id}
              to={`/admin/trips/${trip.id}`}
              className="bg-background border border-border rounded-sm p-5 hover:border-accent transition-colors block"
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
                <span className="text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground">
                  {trip.status}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <AddTripDialog open={showAddTrip} onOpenChange={setShowAddTrip} clientId={clientId!} onCreated={fetchData} />

      {/* Edit Client Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Client</DialogTitle>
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
