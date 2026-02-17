import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, ArrowLeft, MapPin, Calendar, Pencil, Loader2, MessageSquare, Send } from "lucide-react";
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

interface Comment {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
}

const AdminClientDetail = () => {
  const { clientId } = useParams();
  const { user } = useAuth();
  const [client, setClient] = useState<Client | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [showAddTrip, setShowAddTrip] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ first_name: "", last_name: "", email: "", phone: "", notes: "", client_type: "lead" });
  const [saving, setSaving] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [showComments, setShowComments] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [postingComment, setPostingComment] = useState(false);

  const fetchData = async () => {
    if (!clientId) return;
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (c) {
      setClient(c as unknown as Client);
    }
    const { data: t } = await supabase.from("trips").select("*").eq("client_id", clientId).order("start_date", { ascending: false });
    setTrips((t as Trip[]) || []);
    const { data: cc } = await supabase.from("client_comments").select("*").eq("client_id", clientId).order("created_at", { ascending: true });
    setComments((cc as Comment[]) || []);
  };

  useEffect(() => { fetchData(); }, [clientId]);

  const addComment = async () => {
    if (!newComment.trim() || !clientId || !user) return;
    setPostingComment(true);
    const { error } = await supabase.from("client_comments").insert({ client_id: clientId, user_id: user.id, content: newComment.trim() } as any);
    setPostingComment(false);
    if (error) { toast.error("Failed to add comment"); return; }
    setNewComment("");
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

        {/* Comments toggle button */}
        <div className="flex justify-end mt-4 pt-3 border-t border-border">
          <button
            onClick={() => setShowComments(!showComments)}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-accent transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Add a Comment</span>
            {comments.length > 0 && (
              <span className="bg-accent/10 text-accent text-xs font-semibold px-2 py-0.5 rounded-full">
                {comments.length}
              </span>
            )}
          </button>
        </div>

        {/* Expandable comments section */}
        {showComments && (
          <div className="mt-3 space-y-3">
            {comments.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {comments.map((c) => (
                  <div key={c.id} className="bg-muted rounded-sm px-3 py-2">
                    <p className="text-sm text-foreground">{c.content}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(c.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <Input
                placeholder="Write a comment…"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && addComment()}
              />
              <Button size="icon" onClick={addComment} disabled={postingComment || !newComment.trim()}>
                {postingComment ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </div>
        )}
      </div>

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
