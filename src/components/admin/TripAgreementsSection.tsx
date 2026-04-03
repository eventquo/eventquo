import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

interface Template {
  id: string;
  name: string;
  body: string;
}

interface ClientInfo {
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
}

interface TripInfo {
  name: string;
  destination: string | null;
  start_date: string | null;
  end_date: string | null;
}

const replaceTokens = (body: string, client: ClientInfo | null, trip: TripInfo | null, companyName: string) => {
  let result = body;
  result = result.replace(/\{\{client_first_name\}\}/g, client?.first_name || "");
  result = result.replace(/\{\{client_last_name\}\}/g, client?.last_name || "");
  result = result.replace(/\{\{client_email\}\}/g, client?.email || "");
  result = result.replace(/\{\{client_phone\}\}/g, client?.phone || "");
  result = result.replace(/\{\{event_name\}\}/g, trip?.name || "");
  result = result.replace(/\{\{event_destination\}\}/g, trip?.destination || "");
  result = result.replace(/\{\{event_start_date\}\}/g, trip?.start_date ? new Date(trip.start_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
  result = result.replace(/\{\{event_end_date\}\}/g, trip?.end_date ? new Date(trip.end_date + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
  result = result.replace(/\{\{company_name\}\}/g, companyName);
  result = result.replace(/\{\{today_date\}\}/g, new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }));
  return result;
};

const TripAgreementsSection = ({ tripId }: { tripId: string }) => {
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", body: "" });
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [saving, setSaving] = useState(false);

  // Context for token replacement
  const [clientInfo, setClientInfo] = useState<ClientInfo | null>(null);
  const [tripInfo, setTripInfo] = useState<TripInfo | null>(null);
  const [companyName, setCompanyName] = useState("");

  const fetchAll = async () => {
    // Fetch agreements for this trip
    const { data: agr } = await (supabase.from("agreements" as any).select("*").eq("trip_id", tripId).order("created_at", { ascending: false }) as any);
    setAgreements((agr as Agreement[]) || []);

    // Fetch trip + client + org for token replacement
    const { data: trip } = await supabase.from("trips").select("name, destination, start_date, end_date, client_id, org_id").eq("id", tripId).maybeSingle();
    if (trip) {
      setTripInfo(trip as TripInfo);
      const tripOrgId = (trip as any).org_id;

      // Fetch templates scoped to this org
      if (tripOrgId) {
        const { data: tmpl } = await (supabase.from("agreement_templates" as any).select("id, name, body").eq("org_id", tripOrgId).order("name") as any);
        setTemplates((tmpl as Template[]) || []);

        const { data: org } = await supabase.from("organizations").select("name").eq("id", tripOrgId).maybeSingle();
        setCompanyName((org as any)?.name || "");
      }

      const { data: client } = await supabase.from("clients").select("first_name, last_name, email, phone").eq("id", (trip as any).client_id).maybeSingle();
      setClientInfo(client as ClientInfo | null);
    }
    setLoading(false);
  };

  useEffect(() => { fetchAll(); }, [tripId]);

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const tmpl = templates.find((t) => t.id === templateId);
    if (tmpl) {
      const resolvedBody = replaceTokens(tmpl.body, clientInfo, tripInfo, companyName);
      setForm({ title: tmpl.name, body: resolvedBody });
    }
  };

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
    setSelectedTemplate("");
    fetchAll();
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
    fetchAll();
  };

  const handleSend = async (id: string) => {
    const { error } = await (supabase.from("agreements" as any) as any).update({ status: "sent" }).eq("id", id);
    if (error) { toast.error("Failed to send"); return; }
    toast.success("Agreement sent to client for signing");
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this agreement?")) return;
    await (supabase.from("agreements" as any) as any).delete().eq("id", id);
    toast.success("Agreement deleted");
    fetchAll();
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
        <Button size="sm" variant="outline" onClick={() => { setForm({ title: "", body: "" }); setSelectedTemplate(""); setShowCreate(true); }} className="gap-2">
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

      {/* Create Dialog — with template selector */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">New Agreement</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 mt-2">
            {templates.length > 0 && (
              <div>
                <label className="text-xs font-sans text-muted-foreground mb-1 block">Start from Template</label>
                <Select value={selectedTemplate} onValueChange={handleTemplateSelect}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a template (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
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
        <DialogContent className="sm:max-w-2xl">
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
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto p-0">
          {previewAgreement && (
            <div className="bg-background min-h-[60vh]">
              <div className="border-b border-border px-8 py-5">
                <DialogHeader>
                  <DialogTitle className="font-serif text-2xl">{previewAgreement.title}</DialogTitle>
                </DialogHeader>
                <p className="text-xs text-muted-foreground mt-1">
                  Created {new Date(previewAgreement.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                </p>
              </div>
              <div className="px-10 py-8 sm:px-16 sm:py-10">
                <div
                  className="prose prose-sm max-w-none font-sans text-sm leading-relaxed text-foreground"
                  dangerouslySetInnerHTML={{ __html: previewAgreement.body }}
                />
                {previewAgreement.status === "signed" && previewAgreement.signature_data && (
                  <div className="mt-10 pt-6 border-t border-border">
                    <p className="text-xs text-muted-foreground mb-3 uppercase tracking-wider font-semibold">Signature</p>
                    {previewAgreement.signature_method === "draw" ? (
                      <img src={previewAgreement.signature_data} alt="Signature" className="max-h-24 border border-border rounded-sm p-2 bg-background" />
                    ) : (
                      <p className="text-lg font-serif italic text-foreground">{previewAgreement.signature_data}</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-3">
                      Signed by {previewAgreement.signed_by_name} on{" "}
                      {new Date(previewAgreement.signed_at!).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TripAgreementsSection;
