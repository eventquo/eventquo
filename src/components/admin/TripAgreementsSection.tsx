import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Plus, FileText, Trash2, Loader2, Send, Eye, Pencil, Check } from "lucide-react";
import { toast } from "sonner";

interface Agreement {
  id: string;
  title: string;
  body: string;
  status: string;
  signed_at: string | null;
  signed_by_name: string | null;
  signature_data: string | null;
  signature_method: string | null;
  created_at: string;
  updated_at: string;
}

const TripAgreementsSection = ({ tripId }: { tripId: string }) => {
  const { user } = useAuth();
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", body: "" });
  const [saving, setSaving] = useState(false);

  const fetchAgreements = async () => {
    const { data } = await (supabase.from("agreements" as any).select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any);
    setAgreements((data as Agreement[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchAgreements(); }, [tripId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    const { error } = await (supabase.from("agreements" as any) as any).insert({
      trip_id: tripId,
      title: form.title.trim(),
      body: form.body.trim(),
      status: "draft",
    });
    setSaving(false);
    if (error) { toast.error("Failed to create agreement"); return; }
    toast.success("Agreement created");
    setShowCreate(false);
    setForm({ title: "", body: "" });
    fetchAgreements();
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEdit || !form.title.trim()) return;
    setSaving(true);
    const { error } = await (supabase.from("agreements" as any) as any).update({
      title: form.title.trim(),
      body: form.body.trim(),
    }).eq("id", showEdit);
    setSaving(false);
    if (error) { toast.error("Failed to update"); return; }
    toast.success("Agreement updated");
    setShowEdit(null);
    setForm({ title: "", body: "" });
    fetchAgreements();
  };

  const handleSend = async (id: string) => {
    const { error } = await (supabase.from("agreements" as any) as any).update({ status: "sent" }).eq("id", id);
    if (error) { toast.error("Failed to send"); return; }
    toast.success("Agreement sent to client for signing");
    fetchAgreements();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this agreement?")) return;
    await (supabase.from("agreements" as any) as any).delete().eq("id", id);
    toast.success("Agreement deleted");
    fetchAgreements();
  };

  const openEdit = (a: Agreement) => {
    setForm({ title: a.title, body: a.body });
    setShowEdit(a.id);
  };

  const previewAgreement = agreements.find(a => a.id === showPreview);

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      draft: "bg-muted text-muted-foreground",
      sent: "bg-primary/10 text-primary",
      signed: "bg-accent/10 text-accent",
    };
    return (
      <span className={`text-[10px] font-sans font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${map[status] || map.draft}`}>
        {status}
      </span>
    );
  };

  if (loading) return <p className="text-sm text-muted-foreground">Loading agreements…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-sans font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-accent/10">
            <FileText className="w-4 h-4 text-accent" />
          </span>
          Agreements
        </h2>
        <Button size="sm" variant="outline" onClick={() => { setForm({ title: "", body: "" }); setShowCreate(true); }} className="gap-2">
          <Plus className="w-4 h-4" /> New Agreement
        </Button>
      </div>

      {agreements.length === 0 ? (
        <p className="text-sm text-muted-foreground">No agreements yet.</p>
      ) : (
        <div className="space-y-3">
          {agreements.map((a) => (
            <div key={a.id} className="bg-muted/30 border border-border rounded-sm p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-sans font-medium text-foreground">{a.title}</h4>
                    {statusBadge(a.status)}
                  </div>
                  {a.status === "signed" && a.signed_by_name && (
                    <p className="text-xs text-accent mt-1 flex items-center gap-1">
                      <Check className="w-3 h-3" />
                      Signed by {a.signed_by_name} on {new Date(a.signed_at!).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      {a.signature_method && ` (${a.signature_method})`}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Created {new Date(a.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => setShowPreview(a.id)} className="p-1.5 text-muted-foreground hover:text-foreground transition-colors" title="Preview">
                    <Eye className="w-4 h-4" />
                  </button>
                  {a.status === "draft" && (
                    <>
                      <button onClick={() => openEdit(a)} className="p-1.5 text-muted-foreground hover:text-foreground transition-colors" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleSend(a.id)} className="p-1.5 text-muted-foreground hover:text-accent transition-colors" title="Send to Client">
                        <Send className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  {a.status !== "signed" && (
                    <button onClick={() => handleDelete(a.id)} className="p-1.5 text-muted-foreground hover:text-destructive transition-colors" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">New Agreement</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-2">
            <Input placeholder="Agreement title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Contract Body</label>
              <Textarea
                placeholder="Type or paste your contract text here…"
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                rows={16}
                className="font-sans text-sm leading-relaxed"
              />
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Create Agreement
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!showEdit} onOpenChange={(open) => { if (!open) setShowEdit(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Edit Agreement</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4 mt-2">
            <Input placeholder="Agreement title *" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Contract Body</label>
              <Textarea
                placeholder="Type or paste your contract text here…"
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                rows={16}
                className="font-sans text-sm leading-relaxed"
              />
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Changes
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={!!showPreview} onOpenChange={(open) => { if (!open) setShowPreview(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">{previewAgreement?.title}</DialogTitle>
          </DialogHeader>
          {previewAgreement && (
            <div className="mt-2">
              <div className="prose prose-sm max-w-none whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
                {previewAgreement.body}
              </div>
              {previewAgreement.status === "signed" && previewAgreement.signature_data && (
                <div className="mt-6 pt-4 border-t border-border">
                  <p className="text-xs text-muted-foreground mb-2">Signature</p>
                  {previewAgreement.signature_method === "draw" ? (
                    <img src={previewAgreement.signature_data} alt="Signature" className="max-h-24 border border-border rounded-sm p-2 bg-background" />
                  ) : (
                    <p className="text-lg font-serif italic text-foreground">{previewAgreement.signature_data}</p>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    Signed by {previewAgreement.signed_by_name} on{" "}
                    {new Date(previewAgreement.signed_at!).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TripAgreementsSection;
