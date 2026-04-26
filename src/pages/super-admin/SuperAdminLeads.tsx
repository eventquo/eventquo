import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, Pencil, Trash2, Check, X, ArrowLeft, Mail, Phone, MessageSquare, Plus, Send, Loader2, FileText, User, Clock, ChevronRight, StickyNote, Paperclip, Upload, Braces, Save } from "lucide-react";
import CsvImportDialog from "@/components/admin/CsvImportDialog";

import BulkActionBar from "@/components/admin/BulkActionBar";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent as AlertContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle as AlertTitle } from "@/components/ui/alert-dialog";
import SATagPicker from "@/components/super-admin/SATagPicker";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Lead {
  id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  hasOrg: boolean;
  company_name?: string | null;
  website?: string | null;
  location?: string | null;
  source?: string | null;
}

interface ClientLead {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  created_at: string;
  company_name?: string | null;
  website?: string | null;
  location?: string | null;
  source?: string | null;
}

type ActiveLead =
  | { type: "profile"; data: Lead }
  | { type: "client"; data: ClientLead };

interface ClientNote {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  comm_type: string;
  subject: string | null;
}

const COMM_TYPES = [
  { value: "call", label: "Phone Call", icon: Phone },
  { value: "email", label: "Email", icon: Mail },
  { value: "text", label: "Text", icon: MessageSquare },
  { value: "other", label: "Other", icon: FileText },
] as const;

const SECTION_ICONS = {
  contact: { icon: User, color: "bg-blue-500" },
  notes: { icon: StickyNote, color: "bg-amber-500" },
  details: { icon: Clock, color: "bg-emerald-500" },
};

const SuperAdminLeads = () => {
  const { user } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clientLeads, setClientLeads] = useState<ClientLead[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [activeLead, setActiveLead] = useState<ActiveLead | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<"profile" | "client">("profile");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saTags, setSaTags] = useState<{ id: string; name: string; color: string }[]>([]);
  const [showImport, setShowImport] = useState(false);
  // Edit state
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", email: "", first_name: "", last_name: "", phone: "", notes: "", company_name: "", website: "", location: "", source: "" });
  const [saving, setSaving] = useState(false);

  // Notes state (for client leads)
  const [clientNotes, setClientNotes] = useState<ClientNote[]>([]);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);
  const [noteSearch, setNoteSearch] = useState("");

  // Create lead state
  const [showCreateLead, setShowCreateLead] = useState(false);
  const [createForm, setCreateForm] = useState({ first_name: "", last_name: "", email: "", phone: "", company_name: "", website: "", location: "", notes: "", source: "" });
  const [creating, setCreating] = useState(false);

  // Compose dialog state
  const [composeMode, setComposeMode] = useState<"email" | "sms" | null>(null);
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeSending, setComposeSending] = useState(false);
  const [composeFile, setComposeFile] = useState<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [showAttachmentWarning, setShowAttachmentWarning] = useState(false);

  // Message templates
  interface MsgTemplate { id: string; name: string; subject: string | null; body: string; }
  const [msgTemplates, setMsgTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  const fetchLeads = async () => {
    const [profilesRes, rolesRes, clientsRes] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, created_at, company_name, website, location, source" as any).order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id").eq("role", "admin"),
      supabase.from("clients").select("id, first_name, last_name, email, phone, notes, created_at, company_name, website, location, source" as any).eq("client_type", "lead").order("created_at", { ascending: false }),
    ]);

    const adminUserIds = new Set((rolesRes.data || []).map((r) => r.user_id));
    const allProfiles = profilesRes.data || [];

    setLeads(
      allProfiles.map((p: any) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        created_at: p.created_at,
        hasOrg: adminUserIds.has(p.id),
        company_name: p.company_name || null,
        website: p.website || null,
        location: p.location || null,
        source: p.source || null,
      }))
    );
    setClientLeads((clientsRes.data || []).map((c: any) => ({
      ...c,
      company_name: c.company_name || null,
      website: c.website || null,
      location: c.location || null,
      source: c.source || null,
    })));

    // Fetch SA tags
    const { data: tagsData } = await (supabase.from("sa_tags" as any).select("id, name, color").order("name") as any);
    setSaTags((tagsData as any[]) || []);

    setLoading(false);
  };

  const fetchNotes = async (clientId: string) => {
    const { data } = await supabase
      .from("client_comments")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });
    setClientNotes((data as ClientNote[]) || []);
  };

  useEffect(() => { fetchLeads(); }, []);

  useEffect(() => {
    if (activeLead?.type === "client") {
      fetchNotes(activeLead.data.id);
    } else {
      setClientNotes([]);
    }
    setEditing(false);
    setShowAddNote(false);
    setNoteSearch("");
  }, [activeLead]);

  const openProfile = (lead: Lead) => setActiveLead({ type: "profile", data: lead });
  const openClient = (cl: ClientLead) => setActiveLead({ type: "client", data: cl });

  const startEdit = () => {
    if (!activeLead) return;
    if (activeLead.type === "profile") {
      setEditForm({ name: activeLead.data.full_name || "", email: activeLead.data.email || "", first_name: "", last_name: "", phone: "", notes: "", company_name: activeLead.data.company_name || "", website: activeLead.data.website || "", location: activeLead.data.location || "", source: activeLead.data.source || "" });
    } else {
      setEditForm({
        name: "",
        first_name: activeLead.data.first_name,
        last_name: activeLead.data.last_name,
        email: activeLead.data.email || "",
        phone: activeLead.data.phone || "",
        notes: activeLead.data.notes || "",
        company_name: activeLead.data.company_name || "",
        website: activeLead.data.website || "",
        location: activeLead.data.location || "",
        source: activeLead.data.source || "",
      });
    }
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!activeLead) return;
    setSaving(true);
    if (activeLead.type === "profile") {
      const { error } = await (supabase
        .from("profiles")
        .update({ full_name: editForm.name.trim() || null, email: editForm.email.trim() || null, company_name: editForm.company_name.trim() || null, website: editForm.website.trim() || null, location: editForm.location.trim() || null, source: editForm.source.trim() || null } as any)
        .eq("id", activeLead.data.id) as any);
      if (error) { toast.error("Failed to update"); setSaving(false); return; }
      toast.success("Lead updated");
      const updated = { ...activeLead.data, full_name: editForm.name.trim() || null, email: editForm.email.trim() || null, company_name: editForm.company_name.trim() || null, website: editForm.website.trim() || null, location: editForm.location.trim() || null, source: editForm.source.trim() || null };
      setActiveLead({ type: "profile", data: updated });
    } else {
      const { error } = await (supabase
        .from("clients")
        .update({
          first_name: editForm.first_name.trim(),
          last_name: editForm.last_name.trim(),
          email: editForm.email.trim() || null,
          phone: editForm.phone.trim() || null,
          notes: editForm.notes.trim() || null,
          company_name: editForm.company_name.trim() || null,
          website: editForm.website.trim() || null,
          location: editForm.location.trim() || null,
          source: editForm.source.trim() || null,
        } as any)
        .eq("id", activeLead.data.id) as any);
      if (error) { toast.error("Failed to update"); setSaving(false); return; }
      toast.success("Lead updated");
      const updated = {
        ...activeLead.data,
        first_name: editForm.first_name.trim(),
        last_name: editForm.last_name.trim(),
        email: editForm.email.trim() || null,
        phone: editForm.phone.trim() || null,
        notes: editForm.notes.trim() || null,
        company_name: editForm.company_name.trim() || null,
        website: editForm.website.trim() || null,
        location: editForm.location.trim() || null,
        source: editForm.source.trim() || null,
      };
      setActiveLead({ type: "client", data: updated });
    }
    setSaving(false);
    setEditing(false);
    fetchLeads();
  };

  const confirmDelete = async () => {
    if (!deletingId) return;
    if (deletingType === "profile") {
      await supabase.from("user_roles").delete().eq("user_id", deletingId);
      const { error } = await supabase.from("profiles").delete().eq("id", deletingId);
      if (error) { toast.error("Failed to delete"); } else { toast.success("Lead deleted"); }
    } else {
      const { error } = await supabase.from("clients").delete().eq("id", deletingId);
      if (error) { toast.error("Failed to delete"); } else { toast.success("Lead deleted"); }
    }
    setDeletingId(null);
    setActiveLead(null);
    fetchLeads();
  };
  const createLead = async () => {
    if (!createForm.first_name.trim() || !createForm.last_name.trim()) { toast.error("First and last name are required"); return; }
    setCreating(true);
    const { error } = await (supabase.from("clients").insert({
      first_name: createForm.first_name.trim(),
      last_name: createForm.last_name.trim(),
      email: createForm.email.trim() || null,
      phone: createForm.phone.trim() || null,
      company_name: createForm.company_name.trim() || null,
      website: createForm.website.trim() || null,
      location: createForm.location.trim() || null,
      source: createForm.source.trim() || null,
      notes: createForm.notes.trim() || null,
      client_type: "lead",
    } as any) as any);
    setCreating(false);
    if (error) { toast.error("Failed to create lead"); return; }
    // Trigger flow processing for new contact
    supabase.functions.invoke("process-flows").catch(() => {});
    toast.success("Lead created");
    setShowCreateLead(false);
    setCreateForm({ first_name: "", last_name: "", email: "", phone: "", company_name: "", website: "", location: "", notes: "", source: "" });
    fetchLeads();
  };

  const addNote = async () => {
    if (!noteForm.content.trim() || !activeLead || activeLead.type !== "client" || !user) return;
    setPostingNote(true);
    const { error } = await supabase.from("client_comments").insert({
      client_id: activeLead.data.id,
      user_id: user.id,
      content: noteForm.content.trim(),
      comm_type: noteForm.comm_type as any,
      subject: noteForm.subject.trim() || null,
    } as any);
    setPostingNote(false);
    if (error) { toast.error("Failed to add note"); return; }
    setNoteForm({ content: "", comm_type: "other", subject: "" });
    setShowAddNote(false);
    fetchNotes(activeLead.data.id);
  };

  const deleteNote = async (id: string) => {
    const { error } = await supabase.from("client_comments").delete().eq("id", id);
    if (error) { toast.error("Failed to delete note"); return; }
    if (activeLead?.type === "client") fetchNotes(activeLead.data.id);
  };

  const openCompose = async (mode: "email" | "sms") => {
    setComposeMode(mode);
    setComposeSubject("");
    setComposeBody("");
    setComposeFile(null);
    setShowTemplates(false);
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body").eq("channel", mode).order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setComposeBody(tpl.body);
    if (tpl.subject) setComposeSubject(tpl.subject);
    setShowTemplates(false);
  };

  const insertToken = (token: string) => {
    setComposeBody((prev) => prev + token);
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTemplateName.trim() || !composeBody.trim()) return;
    setSavingTemplate(true);
    await (supabase.from("message_templates" as any).insert({ name: saveTemplateName.trim(), subject: composeSubject.trim() || null, body: composeBody, channel: "email" } as any) as any);
    toast.success("Template saved");
    setSavingTemplate(false);
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body").eq("channel", composeMode).order("name") as any);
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
    if (!activeLead || !user) return;
    setComposeSending(true);

    const isClient = activeLead.type === "client";
    const email = activeLead.data.email;
    const phone = isClient ? (activeLead.data as ClientLead).phone : null;

    // Upload file if present
    let fileUrl: string | null = null;
    let fileName: string | null = null;
    if (composeFile && isClient) {
      setUploadingFile(true);
      const ext = composeFile.name.split(".").pop();
      const path = `${activeLead.data.id}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("comm-attachments").upload(path, composeFile);
      if (uploadErr) { toast.error("File upload failed"); setUploadingFile(false); setComposeSending(false); return; }
      const { data: urlData } = supabase.storage.from("comm-attachments").getPublicUrl(path);
      fileUrl = urlData.publicUrl;
      fileName = composeFile.name;
      setUploadingFile(false);
    }

    // Open native client
    if (composeMode === "email" && email) {
      const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
      await copyAndOpenMailto({ to: email, subject: composeSubject, htmlBody: composeBody });
      toast.success("Formatted email copied — paste into your email body");
    } else if (composeMode === "sms" && phone) {
      const plainBody = htmlToPlain(composeBody);
      const smsBody = plainBody ? `?body=${encodeURIComponent(plainBody)}` : "";
      window.open(`sms:${phone}${smsBody}`, "_blank");
    }

    // Log as note if client lead
    if (isClient) {
      const noteContent = composeMode === "email"
        ? `${composeSubject ? `Subject: ${composeSubject}\n\n` : ""}${composeBody}`
        : composeBody;

      if (noteContent.trim() || fileUrl) {
        await supabase.from("client_comments").insert({
          client_id: activeLead.data.id,
          user_id: user.id,
          content: noteContent.trim() || (fileName ? `Attached: ${fileName}` : ""),
          comm_type: composeMode === "email" ? "email" : "text",
          subject: composeMode === "email" ? (composeSubject.trim() || null) : null,
          file_name: fileName,
          file_url: fileUrl,
        } as any);
        fetchNotes(activeLead.data.id);
      }
    }

    setComposeSending(false);
    setComposeMode(null);
    toast.success(`${composeMode === "email" ? "Email" : "SMS"} opened & logged as note`);
  };


  const filteredProfiles = leads.filter((l) => {
    const q = search.toLowerCase();
    return l.full_name?.toLowerCase().includes(q) || l.email?.toLowerCase().includes(q);
  });

  const filteredClients = clientLeads.filter((l) => {
    const q = search.toLowerCase();
    return `${l.first_name} ${l.last_name}`.toLowerCase().includes(q) || l.email?.toLowerCase().includes(q);
  });

  const inquiries = filteredProfiles.filter((l) => !l.hasOrg);
  const converted = filteredProfiles.filter((l) => l.hasOrg);

  // All selectable items
  const allListItems = [
    ...filteredClients.map(c => ({ id: c.id, email: c.email, name: `${c.first_name} ${c.last_name}`, phone: c.phone })),
    ...inquiries.map(l => ({ id: l.id, email: l.email, name: l.full_name || "", phone: null as string | null })),
    ...converted.map(l => ({ id: l.id, email: l.email, name: l.full_name || "", phone: null as string | null })),
  ];
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };
  const selectedEmails = allListItems.filter(i => selectedIds.has(i.id) && i.email).map(i => i.email!);
  const csvData = allListItems.filter(i => selectedIds.has(i.id)).map(i => ({
    "Name": i.name,
    "Email": i.email || "",
    "Phone": i.phone || "",
  }));

  // ───────── Detail View ─────────
  if (activeLead) {
    const isClient = activeLead.type === "client";
    const name = isClient
      ? `${activeLead.data.first_name} ${activeLead.data.last_name}`
      : activeLead.data.full_name || "—";
    const email = activeLead.data.email;
    const phone = isClient ? activeLead.data.phone : null;
    const leadNotes = isClient ? activeLead.data.notes : null;
    const createdAt = activeLead.data.created_at;
    const companyName = activeLead.data.company_name;
    const websiteUrl = isClient ? (activeLead.data as ClientLead).website : (activeLead.data as Lead).website;
    const locationStr = activeLead.data.location;
    const sourceStr = activeLead.data.source;

    return (
      <div>
        {/* Delete modal */}
        {deletingId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
            <div className="bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-xl p-6 max-w-sm w-full mx-4">
              <h3 className="text-white font-semibold text-lg mb-2">Delete Lead?</h3>
              <p className="text-[hsl(220,10%,50%)] text-sm mb-6">This will permanently delete this lead. This action cannot be undone.</p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setDeletingId(null)} className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors">Cancel</button>
                <button onClick={confirmDelete} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors">Delete</button>
              </div>
            </div>
          </div>
        )}

        <button
          onClick={() => setActiveLead(null)}
          className="flex items-center gap-1.5 text-sm text-[hsl(220,10%,50%)] hover:text-white transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Leads
        </button>

        {/* Contact Info Card */}
        <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6 mb-4">
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className={`w-10 h-10 rounded-full ${SECTION_ICONS.contact.color} flex items-center justify-center shrink-0`}>
                <User className="w-5 h-5 text-white" />
              </div>
              <div>
                {editing ? (
                  <div className="space-y-3">
                    {isClient ? (
                      <div className="flex gap-2">
                        <input value={editForm.first_name} onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })} placeholder="First name" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                        <input value={editForm.last_name} onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })} placeholder="Last name" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                      </div>
                    ) : (
                      <input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="Full name" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-white text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                    )}
                    <input value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} placeholder="Email" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                    <input value={editForm.company_name} onChange={(e) => setEditForm({ ...editForm, company_name: e.target.value })} placeholder="Company" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                    <input value={editForm.website} onChange={(e) => setEditForm({ ...editForm, website: e.target.value })} placeholder="Website" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                    <input value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} placeholder="Location" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                    <input value={editForm.source} onChange={(e) => setEditForm({ ...editForm, source: e.target.value })} placeholder="Source (e.g. Referral, Google, Instagram)" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                    {isClient && (
                      <>
                        <input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} placeholder="Phone" className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)]" />
                        <textarea value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} placeholder="Notes" rows={3} className="bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-[hsl(220,10%,60%)] text-sm w-full focus:outline-none focus:border-[hsl(210,100%,55%)] resize-none" />
                      </>
                    )}
                    <div className="flex gap-2">
                      <button onClick={saveEdit} disabled={saving} className="px-4 py-2 text-sm bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,50%)] text-white rounded-lg transition-colors flex items-center gap-2">
                        {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Save
                      </button>
                      <button onClick={() => setEditing(false)} className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h1 className="text-xl font-semibold text-white mb-1">{name}</h1>
                    <div className="space-y-1 text-sm">
                      {email && <p className="text-[hsl(220,10%,60%)]">{email}</p>}
                      {phone && <p className="text-[hsl(220,10%,60%)]">{phone}</p>}
                      {companyName && <p className="text-[hsl(220,10%,60%)]">🏢 {companyName}</p>}
                      {websiteUrl && <p className="text-[hsl(220,10%,60%)]">🌐 {websiteUrl}</p>}
                      {locationStr && <p className="text-[hsl(220,10%,60%)]">📍 {locationStr}</p>}
                      {sourceStr && <p className="text-[hsl(220,10%,60%)]">📣 Source: {sourceStr}</p>}
                      {leadNotes && <p className="text-[hsl(220,10%,50%)] italic mt-2">{leadNotes}</p>}
                    </div>
                    <p className="text-xs text-[hsl(220,10%,40%)] mt-2 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      {format(new Date(createdAt), "MMM d, yyyy 'at' h:mm a")}
                    </p>
                    <div className="mt-3">
                      <SATagPicker
                        entityType={isClient ? "client" : "lead"}
                        entityId={activeLead.data.id}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
            {!editing && (
              <div className="flex items-center gap-2 flex-wrap justify-end ml-4">
                {email && (
                  <button
                    onClick={() => openCompose("email")}
                    className="w-9 h-9 rounded-full bg-blue-500 text-white flex items-center justify-center hover:bg-blue-600 transition-colors"
                    title="Compose Email"
                  >
                    <Mail className="w-4 h-4" />
                  </button>
                )}
                {phone && (
                  <button
                    onClick={() => openCompose("sms")}
                    className="w-9 h-9 rounded-full bg-emerald-500 text-white flex items-center justify-center hover:bg-emerald-600 transition-colors"
                    title="Compose Text"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                )}
                {phone && (
                  <button
                    onClick={() => window.open(`tel:${phone}`, "_blank")}
                    className="w-9 h-9 rounded-full bg-purple-500 text-white flex items-center justify-center hover:bg-purple-600 transition-colors"
                    title="Call"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={startEdit}
                  className="w-9 h-9 rounded-full bg-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] flex items-center justify-center hover:bg-[hsl(220,15%,30%)] hover:text-white transition-colors"
                  title="Edit"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setDeletingId(activeLead.data.id);
                    setDeletingType(activeLead.type === "profile" ? "profile" : "client");
                  }}
                  className="w-9 h-9 rounded-full bg-[hsl(220,15%,25%)] text-red-400 flex items-center justify-center hover:bg-red-600 hover:text-white transition-colors"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Compose Email/SMS Dialog */}
        {composeMode && (
          <Dialog open={!!composeMode} onOpenChange={(open) => !open && setComposeMode(null)}>
            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle className="text-lg font-semibold flex items-center gap-2">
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
                      {composeMode === "email" ? email : phone}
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
                       <PopoverContent className="w-56 p-0" align="start" side="bottom" avoidCollisions={false} onWheel={(e) => e.stopPropagation()}>
                        <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-0.5 overscroll-contain">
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
                      <span className="font-medium text-foreground">Heads up:</span> This will open your default {composeMode === "email" ? "email client" : "messaging app"} with the message pre-filled. A copy will also be saved as a note.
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


        {isClient && (
          <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-full ${SECTION_ICONS.notes.color} flex items-center justify-center shrink-0`}>
                  <StickyNote className="w-4 h-4 text-white" />
                </div>
                <h2 className="text-base font-semibold text-white">
                  Notes
                  {clientNotes.length > 0 && (
                    <span className="ml-2 text-xs font-semibold bg-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] px-2 py-0.5 rounded-full">
                      {clientNotes.length}
                    </span>
                  )}
                </h2>
              </div>
              <button
                onClick={() => setShowAddNote(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,50%)] text-white rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Note
              </button>
            </div>

            {clientNotes.length > 0 && (
              <div className="relative mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
                <input
                  type="text"
                  placeholder="Search notes…"
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,22%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
                />
              </div>
            )}

            {showAddNote && (
              <div className="border border-[hsl(220,15%,22%)] rounded-lg p-4 mb-4 space-y-3 bg-[hsl(220,15%,12%)]">
                <div className="flex gap-3">
                  <select
                    value={noteForm.comm_type}
                    onChange={(e) => setNoteForm({ ...noteForm, comm_type: e.target.value })}
                    className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-[hsl(210,100%,55%)]"
                  >
                    {COMM_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Subject (optional)"
                    value={noteForm.subject}
                    onChange={(e) => setNoteForm({ ...noteForm, subject: e.target.value })}
                    className="flex-1 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
                  />
                </div>
                <textarea
                  placeholder="Note details…"
                  value={noteForm.content}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                  rows={3}
                  className="w-full bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,25%)] rounded-lg px-3 py-2 text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)] resize-none"
                />
                <div className="flex gap-2 justify-end">
                  <button onClick={() => setShowAddNote(false)} className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors">Cancel</button>
                  <button
                    onClick={addNote}
                    disabled={postingNote || !noteForm.content.trim()}
                    className="flex items-center gap-2 px-4 py-2 text-sm bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,50%)] text-white rounded-lg transition-colors disabled:opacity-50"
                  >
                    {postingNote ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />} Save Note
                  </button>
                </div>
              </div>
            )}

            {(() => {
              const q = noteSearch.toLowerCase().trim();
              const filtered = q
                ? clientNotes.filter((n) =>
                    n.content.toLowerCase().includes(q) ||
                    (n.subject && n.subject.toLowerCase().includes(q)) ||
                    n.comm_type.toLowerCase().includes(q)
                  )
                : clientNotes;

              if (filtered.length === 0 && !showAddNote) {
                return (
                  <p className="text-[hsl(220,10%,40%)] text-sm text-center py-6">
                    No notes yet. Add one to start tracking communications.
                  </p>
                );
              }

              const commIcon = (type: string) => {
                const t = COMM_TYPES.find((c) => c.value === type);
                if (!t) return <FileText className="w-3.5 h-3.5" />;
                const Icon = t.icon;
                return <Icon className="w-3.5 h-3.5" />;
              };

              return (
                <div className="space-y-3">
                  {filtered.map((note) => (
                    <div key={note.id} className="group flex gap-3 p-3 rounded-lg bg-[hsl(220,15%,12%)] border border-[hsl(220,15%,20%)]">
                      <div className="w-7 h-7 rounded-full bg-[hsl(220,15%,25%)] text-[hsl(220,10%,55%)] flex items-center justify-center shrink-0 mt-0.5">
                        {commIcon(note.comm_type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        {note.subject && (
                          <p className="text-sm font-medium text-white mb-0.5">{note.subject}</p>
                        )}
                        <p className="text-sm text-[hsl(220,10%,60%)] whitespace-pre-wrap">{note.content}</p>
                        {(note as any).file_name && (note as any).file_url && (
                          <a href={(note as any).file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 mt-1.5 text-xs text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,65%)] transition-colors">
                            <Paperclip className="w-3 h-3" /> {(note as any).file_name}
                          </a>
                        )}
                        <p className="text-xs text-[hsl(220,10%,40%)] mt-1">
                          {format(new Date(note.created_at), "MMM d, yyyy 'at' h:mm a")}
                        </p>
                      </div>
                      <button
                        onClick={() => deleteNote(note.id)}
                        className="opacity-0 group-hover:opacity-100 text-[hsl(220,10%,40%)] hover:text-red-400 transition-all shrink-0"
                        title="Delete note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  // ───────── List View ─────────
  const allSelected = allListItems.length > 0 && allListItems.every(i => selectedIds.has(i.id));
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allListItems.map(i => i.id)));
    }
  };

  const renderLeadRow = (
    id: string,
    name: string,
    email: string | null,
    date: string,
    badge: { label: string; color: string },
    onClick: () => void,
    extra?: string | null
  ) => {
    const isSelected = selectedIds.has(id);
    const initials = (name || "?").split(" ").map(w => w.charAt(0)).join("").slice(0, 2).toUpperCase();
    return (
    <div
      key={id}
      className="flex items-center gap-4 w-full px-4 py-3.5 text-left hover:bg-[hsl(220,15%,17%)] transition-colors border-b border-[hsl(220,15%,18%)] last:border-0"
    >
      <button
        onClick={(e) => { e.stopPropagation(); toggleSelect(id); }}
        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-all shrink-0 ${
          isSelected
            ? "bg-[hsl(210,100%,55%)] text-white"
            : "bg-[hsl(220,15%,25%)] text-[hsl(220,10%,55%)] hover:bg-[hsl(220,15%,30%)]"
        }`}
      >
        {isSelected ? <Check className="w-4 h-4" /> : initials}
      </button>
      <button onClick={onClick} className="flex items-center gap-4 flex-1 min-w-0">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-white truncate">{name || "—"}</p>
          <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${badge.color}`}>
            {badge.label}
          </span>
        </div>
        <p className="text-xs text-[hsl(220,10%,50%)] truncate">{email || "No email"}{extra ? ` · ${extra}` : ""}</p>
      </div>
      <span className="text-xs text-[hsl(220,10%,40%)] shrink-0 hidden sm:block">{format(new Date(date), "MMM d, yyyy")}</span>
      <ChevronRight className="w-4 h-4 text-[hsl(220,10%,30%)] shrink-0" />
      </button>
    </div>
    );
  };

  return (
    <div>
      {/* Delete confirmation modal */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-[hsl(220,15%,13%)] border border-[hsl(220,15%,22%)] rounded-xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-white font-semibold text-lg mb-2">Delete Lead?</h3>
            <p className="text-[hsl(220,10%,50%)] text-sm mb-6">This will permanently delete this lead. This action cannot be undone.</p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setDeletingId(null)} className="px-4 py-2 text-sm text-[hsl(220,10%,60%)] hover:text-white transition-colors">Cancel</button>
              <button onClick={confirmDelete} className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors">Delete</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-1">
        <h1 className="text-2xl font-semibold text-white">Leads & Inquiries</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreateLead(true)}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-[hsl(210,100%,55%)] hover:bg-[hsl(210,100%,50%)] text-white rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" /> Create Lead
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-sm bg-[hsl(220,15%,20%)] hover:bg-[hsl(220,15%,25%)] text-[hsl(220,10%,60%)] hover:text-white border border-[hsl(220,15%,25%)] rounded-lg transition-colors"
          >
            <Upload className="w-4 h-4" /> Import CSV
          </button>
        </div>
      </div>
      <p className="text-[hsl(220,10%,50%)] text-sm mb-6">Contact form submissions and platform sign-ups</p>

      <div className="relative mb-6 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[hsl(220,10%,40%)]" />
        <input
          type="text"
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-lg text-sm text-white placeholder:text-[hsl(220,10%,40%)] focus:outline-none focus:border-[hsl(210,100%,55%)]"
        />
      </div>

      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={toggleSelectAll}
          className="text-xs font-semibold uppercase tracking-wider text-[hsl(210,100%,55%)] hover:text-[hsl(210,100%,65%)] transition-colors"
        >
          {allSelected ? "Deselect All" : "Select All"}
        </button>
      </div>

      {loading ? (
        <p className="text-[hsl(220,10%,50%)]">Loading…</p>
      ) : (
        <div className="space-y-6">
          {/* Contact Form Leads */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center">
                <Mail className="w-3 h-3 text-white" />
              </div>
              <h2 className="text-xs uppercase tracking-wider text-amber-400 font-semibold">
                Contact Form Leads ({filteredClients.length})
              </h2>
            </div>
            {filteredClients.length === 0 ? (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6 text-center">
                <p className="text-[hsl(220,10%,50%)]">No contact form leads found.</p>
              </div>
            ) : (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl overflow-hidden">
                {filteredClients.map((cl) =>
                  renderLeadRow(
                    cl.id,
                    `${cl.first_name} ${cl.last_name}`,
                    cl.email,
                    cl.created_at,
                    { label: "Contact", color: "bg-amber-500/20 text-amber-400" },
                    () => openClient(cl),
                    cl.phone
                  )
                )}
              </div>
            )}
          </div>

          {/* Platform Sign-ups */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 rounded-full bg-yellow-500 flex items-center justify-center">
                <User className="w-3 h-3 text-white" />
              </div>
              <h2 className="text-xs uppercase tracking-wider text-yellow-400 font-semibold">
                Platform Sign-ups ({inquiries.length})
              </h2>
            </div>
            {inquiries.length === 0 ? (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6 text-center">
                <p className="text-[hsl(220,10%,50%)]">No inquiries found.</p>
              </div>
            ) : (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl overflow-hidden">
                {inquiries.map((l) =>
                  renderLeadRow(
                    l.id,
                    l.full_name || "—",
                    l.email,
                    l.created_at,
                    { label: "Sign-up", color: "bg-yellow-500/20 text-yellow-400" },
                    () => openProfile(l)
                  )
                )}
              </div>
            )}
          </div>

          {/* Converted */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 rounded-full bg-green-500 flex items-center justify-center">
                <Check className="w-3 h-3 text-white" />
              </div>
              <h2 className="text-xs uppercase tracking-wider text-green-400 font-semibold">
                Converted — Have Org ({converted.length})
              </h2>
            </div>
            {converted.length === 0 ? (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl p-6 text-center">
                <p className="text-[hsl(220,10%,50%)]">No converted leads found.</p>
              </div>
            ) : (
              <div className="bg-[hsl(220,15%,15%)] border border-[hsl(220,15%,20%)] rounded-xl overflow-hidden">
                {converted.map((l) =>
                  renderLeadRow(
                    l.id,
                    l.full_name || "—",
                    l.email,
                    l.created_at,
                    { label: "Converted", color: "bg-green-500/20 text-green-400" },
                    () => openProfile(l)
                  )
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <BulkActionBar
        selectedCount={selectedIds.size}
        totalCount={allListItems.length}
        onSelectAll={() => setSelectedIds(new Set(allListItems.map(i => i.id)))}
        onClearSelection={() => setSelectedIds(new Set())}
        selectedEmails={selectedEmails}
        selectedIds={Array.from(selectedIds)}
        tags={saTags.map(t => ({ id: t.id, name: t.name, color: t.color || "#6b7280" }))}
        tagConfig={{ table: "sa_client_tags", fkColumn: "client_id" }}
        csvData={csvData}
        csvFilename="leads-export.csv"
        onTagsAdded={fetchLeads}
        dark
        userId={user?.id || ""}
        onEmailSent={fetchLeads}
      />

      <CsvImportDialog
        open={showImport}
        onOpenChange={setShowImport}
        onImported={fetchLeads}
        table="clients"
        title="Import Leads from CSV"
        fieldMappings={[
          { dbColumn: "first_name", label: "First Name", required: true },
          { dbColumn: "last_name", label: "Last Name" },
          { dbColumn: "email", label: "Email" },
          { dbColumn: "phone", label: "Phone" },
          { dbColumn: "source", label: "Source" },
          { dbColumn: "notes", label: "Notes" },
        ]}
        tagConfig={{
          tagTable: "sa_tags",
          junctionTable: "sa_lead_tags",
          fkColumn: "profile_id",
          createExtras: async () => {
            const { data } = await supabase.auth.getUser();
            return { created_by: data.user?.id };
          },
        }}
      />

      {/* Create Lead Dialog */}
      <Dialog open={showCreateLead} onOpenChange={setShowCreateLead}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold flex items-center gap-2">
              <Plus className="w-5 h-5" /> Create Lead
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-4">
            <div className="flex gap-2">
              <Input placeholder="First name *" value={createForm.first_name} onChange={(e) => setCreateForm({ ...createForm, first_name: e.target.value })} />
              <Input placeholder="Last name *" value={createForm.last_name} onChange={(e) => setCreateForm({ ...createForm, last_name: e.target.value })} />
            </div>
            <Input placeholder="Email" type="email" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} />
            <Input placeholder="Phone" value={createForm.phone} onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })} />
            <Input placeholder="Company" value={createForm.company_name} onChange={(e) => setCreateForm({ ...createForm, company_name: e.target.value })} />
            <Input placeholder="Website" value={createForm.website} onChange={(e) => setCreateForm({ ...createForm, website: e.target.value })} />
            <Input placeholder="Location" value={createForm.location} onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })} />
            <Input placeholder="Source (e.g. Referral, Google, Instagram)" value={createForm.source} onChange={(e) => setCreateForm({ ...createForm, source: e.target.value })} />
            <Textarea placeholder="Notes" value={createForm.notes} onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })} rows={3} />
            <div className="flex gap-3 justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setShowCreateLead(false)}>Cancel</Button>
              <Button size="sm" onClick={createLead} disabled={creating || !createForm.first_name.trim() || !createForm.last_name.trim()} className="gap-1.5">
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Create
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SuperAdminLeads;
