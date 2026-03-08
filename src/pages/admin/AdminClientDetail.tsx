import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent as AlertContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle as AlertTitle } from "@/components/ui/alert-dialog";
import { Plus, ArrowLeft, MapPin, Calendar, Pencil, Loader2, Send, Phone, Mail, MessageSquare, FileText, Trash2, CreditCard, Eye, ShieldCheck, Search, Paperclip, X, BookTemplate, Braces, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { formatPhone } from "@/lib/utils";
import AddTripDialog from "@/components/admin/AddTripDialog";
import ClientPayments from "@/components/admin/ClientPayments";
import TagPicker from "@/components/admin/TagPicker";
import { useCardPreferences } from "@/hooks/useCardPreferences";
import CardVisibilityToggle from "@/components/admin/CardVisibilityToggle";
import ContactTodos from "@/components/admin/ContactTodos";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import EmailTagApply, { applyTagToContacts } from "@/components/admin/EmailTagApply";

const CLIENT_CARDS = [
  { key: "contact_info", label: "Contact Info" },
  { key: "notes", label: "Notes" },
  { key: "tasks", label: "Tasks" },
  { key: "portal_access", label: "Portal Access" },
  { key: "stripe_card", label: "Stripe Card on File" },
  { key: "payments", label: "Payments" },
  { key: "events", label: "Events" },
];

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
  source?: string | null;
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
  file_name: string | null;
  file_url: string | null;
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
  const [editForm, setEditForm] = useState({ first_name: "", last_name: "", email: "", phone: "", notes: "", client_type: "lead", source: "" });
  const [saving, setSaving] = useState(false);
  const { hiddenCards, toggleCard, isVisible } = useCardPreferences("client_detail", CLIENT_CARDS);
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [showNotes, setShowNotes] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);
  const [noteSearch, setNoteSearch] = useState("");

  // Compose dialog state
  const [composeMode, setComposeMode] = useState<"email" | "sms" | null>(null);
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeSending, setComposeSending] = useState(false);
  const [composeFile, setComposeFile] = useState<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [showAttachmentWarning, setShowAttachmentWarning] = useState(false);

  // Message templates
  interface MsgTemplate { id: string; name: string; body: string; }
  const [msgTemplates, setMsgTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [composeTagId, setComposeTagId] = useState<string | null>(null);

  // Stripe card on file
  const [hasStripeKey, setHasStripeKey] = useState(false);
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const [sendingInvite, setSendingInvite] = useState(false);

  const fetchData = async () => {
    if (!clientId) return;
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (c) {
      setClient(c as unknown as Client);
      if (!(c as any).is_read) {
        await supabase.from("clients").update({ is_read: true } as any).eq("id", clientId);
      }
    }
    const { data: primaryTrips } = await supabase.from("trips").select("*").eq("client_id", clientId).order("start_date", { ascending: false });
    const { data: linkedRows } = await supabase.from("trip_clients").select("trip_id").eq("client_id", clientId);
    const linkedTripIds = (linkedRows || []).map((r) => r.trip_id);
    let associatedTrips: any[] = [];
    if (linkedTripIds.length > 0) {
      const { data: at } = await supabase.from("trips").select("*").in("id", linkedTripIds);
      associatedTrips = at || [];
    }
    const allTrips = [...(primaryTrips || []), ...associatedTrips];
    const seen = new Set<string>();
    const deduped = allTrips.filter((t) => { if (seen.has(t.id)) return false; seen.add(t.id); return true; });
    deduped.sort((a, b) => (b.start_date || "").localeCompare(a.start_date || ""));
    setTrips(deduped as Trip[]);
    const { data: cc } = await supabase.from("client_comments").select("*").eq("client_id", clientId).order("created_at", { ascending: false });
    setNotes((cc as ClientNote[]) || []);
  };

  const fetchCardInfo = async (cId: string) => {
    setLoadingCard(true);
    try {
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
      source: (client as any).source || "",
    });
    setShowEdit(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return;
    setSaving(true);
    const { error } = await (supabase.from("clients").update({
      first_name: editForm.first_name.trim(),
      last_name: editForm.last_name.trim(),
      email: editForm.email.trim() || null,
      phone: editForm.phone.trim() || null,
      notes: editForm.notes.trim() || null,
      client_type: editForm.client_type as any,
      source: editForm.source.trim() || null,
    } as any).eq("id", clientId) as any);
    setSaving(false);
    if (error) {
      toast.error("Failed to update contact");
    } else {
      toast.success("Contact updated");
      setShowEdit(false);
      fetchData();
    }
  };

  const openCompose = async (mode: "email" | "sms") => {
    setComposeMode(mode);
    setComposeSubject("");
    setComposeBody("");
    setComposeFile(null);
    setShowTemplates(false);
    setComposeTagId(null);
    // Fetch message templates
    const { data } = await (supabase.from("message_templates" as any).select("id, name, body").order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) { toast.error("File must be under 10MB"); return; }
      setComposeFile(file);
    }
  };

  const handleComposeSendClick = () => {
    if (composeFile && composeMode === "email") {
      setShowAttachmentWarning(true);
      return;
    }
    handleComposeSend();
  };

  const handleComposeSend = async () => {
    setShowAttachmentWarning(false);
    if (!client || !user || !clientId) return;
    setComposeSending(true);

    // Upload file if present
    let fileUrl: string | null = null;
    let fileName: string | null = null;
    if (composeFile) {
      setUploadingFile(true);
      const ext = composeFile.name.split(".").pop();
      const path = `${clientId}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("comm-attachments").upload(path, composeFile);
      if (uploadErr) { toast.error("File upload failed"); setUploadingFile(false); setComposeSending(false); return; }
      const { data: urlData } = supabase.storage.from("comm-attachments").getPublicUrl(path);
      fileUrl = urlData.publicUrl;
      fileName = composeFile.name;
      setUploadingFile(false);
    }

    const plainBody = htmlToPlain(composeBody);

    if (composeMode === "email" && client.email) {
      const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
      await copyAndOpenMailto({ to: client.email, subject: composeSubject, htmlBody: composeBody });
      toast.success("Formatted email copied — paste into your email body");
    } else if (composeMode === "sms" && client.phone) {
      const smsBody = plainBody ? `?body=${encodeURIComponent(plainBody)}` : "";
      window.open(`sms:${client.phone}${smsBody}`, "_blank");
    }

    // Log as note (preserve HTML)
    const noteContent = composeMode === "email"
      ? `${composeSubject ? `Subject: ${composeSubject}\n\n` : ""}${composeBody}`
      : composeBody;

    if (noteContent.trim() || fileUrl) {
      await supabase.from("client_comments").insert({
        client_id: clientId,
        user_id: user.id,
        content: noteContent.trim() || (fileName ? `Attached: ${fileName}` : ""),
        comm_type: (composeMode === "email" ? "email" : "text") as any,
        subject: composeMode === "email" ? (composeSubject.trim() || null) : null,
        file_name: fileName,
        file_url: fileUrl,
      } as any);
      fetchData();
    }

    // Apply tag if selected
    if (composeTagId && clientId) {
      await applyTagToContacts(composeTagId, [clientId]);
    }

    setComposeSending(false);
    setComposeMode(null);
    toast.success(`${composeMode === "email" ? "Email" : "SMS"} opened & logged as note${composeTagId ? " + tag applied" : ""}`);
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setComposeBody(tpl.body);
    setShowTemplates(false);
  };

  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const insertToken = (token: string) => {
    setComposeBody((prev) => prev + token);
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTemplateName.trim() || !composeBody.trim()) return;
    setSavingTemplate(true);
    const { error } = await (supabase.from("message_templates" as any) as any).insert({
      name: saveTemplateName.trim(),
      body: composeBody,
      channel: composeMode === "email" ? "email" : "sms",
    });
    setSavingTemplate(false);
    if (error) { toast.error("Failed to save template"); return; }
    toast.success("Saved as template");
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase.from("message_templates" as any).select("id, name, body").order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const typeLabel = CLIENT_TYPES.find(t => t.value === client?.client_type)?.label || client?.client_type;

  if (!client) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <Link to="/admin/clients" className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Back to Contacts
        </Link>
        <CardVisibilityToggle cards={CLIENT_CARDS} hiddenCards={hiddenCards} onToggle={toggleCard} />
      </div>

      {/* Contact Information — full width */}
      {isVisible("contact_info") && (
      <div className="bg-background border border-border rounded-sm p-6 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-serif font-medium text-foreground mb-1">
              {client.first_name} {client.last_name}
            </h1>
            <span className="inline-block text-xs font-sans font-semibold tracking-widest uppercase px-3 py-1 bg-muted rounded-full text-muted-foreground mb-2">
              {typeLabel}
            </span>
            <div className="text-sm text-muted-foreground font-sans space-y-0.5">
              {client.email && <p>{client.email}</p>}
              {client.phone && <p>{formatPhone(client.phone)}</p>}
              {(client as any).source && <p className="mt-1">Source: {(client as any).source}</p>}
              {client.notes && <p className="mt-2 italic">{client.notes}</p>}
            </div>
            <div className="mt-3">
              <TagPicker entityType="contact" entityId={clientId!} />
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap">
            {client.email && (
              <button
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                onClick={() => openCompose("email")}
                title="Email"
              >
                <Mail className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              </button>
            )}
            {client.phone && (
              <button
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                onClick={() => openCompose("sms")}
                title="Text"
              >
                <MessageSquare className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              </button>
            )}
            {client.phone && (
              <button
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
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
                title="Call"
              >
                <Phone className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              </button>
            )}
            <button
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              onClick={openEdit}
              title="Edit"
            >
              <Pencil className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            </button>
            <button
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
              onClick={async () => {
                if (!window.confirm("Delete this contact and all associated data? This cannot be undone.")) return;
                await supabase.from("clients").delete().eq("id", clientId!);
                toast.success("Contact deleted");
                navigate("/admin");
              }}
              title="Delete"
            >
              <Trash2 className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>
      </div>
      )}
      {/* Compose Email/SMS Dialog */}
      {composeMode && (
        <Dialog open={!!composeMode} onOpenChange={(open) => !open && setComposeMode(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="font-serif text-xl flex items-center gap-2">
                {composeMode === "email" ? <Mail className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
                {composeMode === "email" ? "Compose Email" : "Compose Text Message"}
              </DialogTitle>
            </DialogHeader>
            <div className="flex flex-col flex-1 min-h-0 py-4 gap-4">
              {/* Recipient */}
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border shrink-0">
                <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-sm text-muted-foreground">
                  To: <span className="font-medium text-foreground">
                    {composeMode === "email" ? client.email : formatPhone(client.phone)}
                  </span>
                </span>
              </div>

              {/* Subject (email only) */}
              {composeMode === "email" && (
                <div className="space-y-1.5 shrink-0">
                  <label className="text-xs font-medium text-muted-foreground">Subject</label>
                  <Input
                    placeholder="Email subject…"
                    value={composeSubject}
                    onChange={(e) => setComposeSubject(e.target.value)}
                  />
                </div>
              )}

              {/* Template & Token toolbar */}
              <div className="shrink-0 flex items-center gap-3 flex-wrap">
                <Popover open={showTemplates} onOpenChange={setShowTemplates}>
                  <PopoverTrigger asChild>
                    <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                      <FileText className="w-3 h-3" />
                      {msgTemplates.length > 0 ? "Use template" : "No templates"}
                    </button>
                  </PopoverTrigger>
                  {msgTemplates.length > 0 && (
                    <PopoverContent className="w-56 p-1.5" align="start" side="bottom">
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {msgTemplates.map(tpl => (
                          <button
                            key={tpl.id}
                            onClick={() => applyTemplate(tpl)}
                            className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors truncate text-foreground"
                          >
                            {tpl.name}
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  )}
                </Popover>

                {composeMode === "email" && (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors">
                        <Braces className="w-3 h-3" />
                        Insert token
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-52 p-1.5" align="start" side="bottom">
                      <div className="max-h-48 overflow-y-auto space-y-0.5">
                        {EMAIL_TOKENS.map(t => (
                          <button
                            key={t.token}
                            onClick={() => insertToken(t.token)}
                            className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors text-foreground flex items-center justify-between gap-2"
                          >
                            <span>{t.label}</span>
                            <span className="text-muted-foreground font-mono text-[10px]">{t.token}</span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                )}

                <span className="text-border">|</span>

                <button
                  onClick={() => setShowSaveTemplate(!showSaveTemplate)}
                  disabled={!composeBody.trim()}
                  className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Save className="w-3 h-3" />
                  Save as template
                </button>

                <span className="text-border">|</span>

                <EmailTagApply selectedTagId={composeTagId} onTagChange={setComposeTagId} />
              </div>

              {/* Save template inline form */}
              {showSaveTemplate && (
                <div className="shrink-0 flex items-center gap-2">
                  <Input
                    placeholder="Template name…"
                    value={saveTemplateName}
                    onChange={(e) => setSaveTemplateName(e.target.value)}
                    className="h-8 text-xs flex-1"
                    autoFocus
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs gap-1"
                    disabled={!saveTemplateName.trim() || savingTemplate}
                    onClick={handleSaveAsTemplate}
                  >
                    {savingTemplate ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                    Save
                  </Button>
                </div>
              )}

              {/* Body — rich text for email, textarea for SMS */}
              <div className="flex flex-col flex-1 min-h-0 space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground shrink-0">Message</label>
                {composeMode === "email" ? (
                  <div className="flex-1 min-h-0 [&_.border]:h-full [&_.border]:flex [&_.border]:flex-col [&_.ProseMirror]:flex-1">
                    <RichTextEditor
                      content={composeBody}
                      onChange={setComposeBody}
                      placeholder="Compose your email…"
                      compact
                    />
                  </div>
                ) : (
                  <Textarea
                    placeholder="Write your text message…"
                    value={composeBody}
                    onChange={(e) => setComposeBody(e.target.value)}
                    rows={4}
                  />
                )}
              </div>

              {/* File attachment */}
              <div className="shrink-0">
                {composeFile ? (
                  <div className="flex items-center gap-2 bg-muted/50 border border-border rounded-md px-3 py-2">
                    <Paperclip className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    <span className="text-sm text-foreground truncate flex-1">{composeFile.name}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0">{(composeFile.size / 1024).toFixed(0)} KB</span>
                    <button onClick={() => setComposeFile(null)} className="text-muted-foreground hover:text-destructive shrink-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 cursor-pointer transition-colors">
                    <Paperclip className="w-3 h-3" /> Attach a file
                    <input type="file" className="hidden" onChange={handleFileSelect} />
                  </label>
                )}
              </div>

              {/* Footer */}
              <div className="shrink-0 space-y-3 pt-2 border-t border-border">
                <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/60 px-3 py-2.5">
                  <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div className="text-xs text-muted-foreground leading-relaxed">
                    <span className="font-medium text-foreground">Heads up:</span> This will open your default {composeMode === "email" ? "email client" : "messaging app"} with the message pre-filled. A copy will also be saved as a note on this contact's timeline.
                    {composeFile && composeMode === "email" && " You'll need to manually attach the file in your email client."}
                  </div>
                </div>
                <div className="flex gap-3 justify-end">
                  <Button variant="outline" size="sm" onClick={() => setComposeMode(null)}>Cancel</Button>
                  <Button
                    size="sm"
                    onClick={handleComposeSendClick}
                    disabled={composeSending || (!composeBody.trim() && !composeFile)}
                    className="gap-1.5"
                  >
                    {composeSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    Open in {composeMode === "email" ? "Email" : "Messages"} & Log Note
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Attachment Warning Dialog */}
      <AlertDialog open={showAttachmentWarning} onOpenChange={setShowAttachmentWarning}>
        <AlertContent>
          <AlertDialogHeader>
            <AlertTitle>Attachment Reminder</AlertTitle>
            <AlertDialogDescription>
              The attached file (<strong>{composeFile?.name}</strong>) cannot be automatically added to your email client. You'll need to manually attach it in your email app. The file is saved and accessible in the contact's notes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleComposeSend}>Continue & Open Email</AlertDialogAction>
          </AlertDialogFooter>
        </AlertContent>
      </AlertDialog>

      {/* Notes / Communication Log — full width, second */}
      {isVisible("notes") && (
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

        {/* Search */}
        {notes.length > 0 && (
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search notes…"
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        )}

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

        {(() => {
          const q = noteSearch.toLowerCase().trim();
          const filtered = q ? notes.filter(n =>
            n.content.toLowerCase().includes(q) ||
            (n.subject && n.subject.toLowerCase().includes(q)) ||
            n.comm_type.toLowerCase().includes(q)
          ) : notes;

          if (filtered.length === 0 && !showAddNote) {
            return <p className="text-muted-foreground text-sm">{q ? "No notes match your search." : "No notes yet."}</p>;
          }
          return (
            <div className="space-y-2">
              {filtered.map((n) => {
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
                          {n.file_name && n.file_url && (
                            <a href={n.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 mt-1.5 text-xs text-primary hover:text-primary/80 transition-colors">
                              <Paperclip className="w-3 h-3" /> {n.file_name}
                            </a>
                          )}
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
          );
        })()}
      </div>
      )}

      {/* Tasks Section */}
      {isVisible("tasks") && clientId && (
        <div className="bg-background border border-border rounded-sm p-6 mb-6">
          <ContactTodos clientId={clientId} onTaskCompleted={fetchData} />
        </div>
      )}

      {/* 2-column grid for remaining sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Portal Access Toggle */}
        {isVisible("portal_access") && (
        <div className="bg-background border border-border rounded-sm p-6">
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
          {/* Send / Resend Invitation */}
          {(client as any).has_portal_access && client.email && (
            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {(client as any).portal_invite_sent_at
                      ? `Invitation sent ${new Date((client as any).portal_invite_sent_at).toLocaleDateString()}`
                      : "No invitation sent yet"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={sendingInvite}
                  onClick={async () => {
                    setSendingInvite(true);
                    try {
                      const { data, error } = await supabase.functions.invoke("invite-contact", {
                        body: { client_id: clientId, portal_only: true },
                      });
                      if (error) throw error;
                      if (data?.error) throw new Error(data.error);
                      toast.success(data?.already_registered
                        ? "Portal access email sent"
                        : "Invitation email sent");
                      fetchData();
                    } catch (err: any) {
                      toast.error(err.message || "Failed to send invitation");
                    } finally {
                      setSendingInvite(false);
                    }
                  }}
                  className="gap-2"
                >
                  {sendingInvite ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {(client as any).portal_invite_sent_at ? "Resend Invitation" : "Send Invitation"}
                </Button>
              </div>
            </div>
          )}
          {/* View Portal as Client */}
          <div className="mt-4 pt-4 border-t border-border">
            <Link
              to="/portal?preview=true"
              className="inline-flex items-center gap-2 text-sm font-sans text-accent hover:underline"
            >
              <Eye className="w-3.5 h-3.5" />
              View Portal as this Contact
            </Link>
          </div>
        </div>
        )}

        {/* Stripe Card on File */}
        {isVisible("stripe_card") && hasStripeKey && (
          <div className="bg-background border border-border rounded-sm p-6">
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


        {/* Payments Section */}
        {isVisible("payments") && (
        <div className="bg-background border border-border rounded-sm p-6">
          <ClientPayments clientId={clientId!} />
        </div>
        )}

        {/* Events */}
        {isVisible("events") && (
        <div className="bg-background border border-border rounded-sm p-6">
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
                  to={`/admin/events/${trip.id}`}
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
            <Input placeholder="Source (e.g. Referral, Google, Instagram)" value={editForm.source} onChange={(e) => setEditForm({ ...editForm, source: e.target.value })} />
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
