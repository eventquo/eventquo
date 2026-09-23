import { useEffect, useState } from "react";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import { useOrgId } from "@/hooks/useOrgId";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { TemplatePickerList } from "@/components/admin/TemplatePickerList";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent as AlertContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle as AlertTitle } from "@/components/ui/alert-dialog";
import { Plus, ArrowLeft, MapPin, Calendar, Pencil, Loader2, Send, Phone, Mail, MessageSquare, FileText, Trash2, CreditCard, Eye, ShieldCheck, Search, Paperclip, X, Braces, Save, User, Users, Zap, XCircle, MousePointerClick, AlertTriangle, Voicemail, Instagram, Facebook, ExternalLink, Linkedin, Globe, FolderOpen, Sparkles, Wand2, PenLine, RotateCcw, Building2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { formatPhone } from "@/lib/utils";
import AddTripDialog from "@/components/admin/AddTripDialog";
import DeletingContactOverlay from "@/components/admin/DeletingContactOverlay";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ClientPayments from "@/components/admin/ClientPayments";
import TagPicker from "@/components/admin/TagPicker";
import { useCardPreferences } from "@/hooks/useCardPreferences";
import CardVisibilityToggle from "@/components/admin/CardVisibilityToggle";
import ContactTodos from "@/components/admin/ContactTodos";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import EmailTagApply, { applyTagToContacts } from "@/components/admin/EmailTagApply";
import CustomFieldsCard from "@/components/admin/CustomFieldsCard";
import SocialDmDialog from "@/components/admin/SocialDmDialog";
import GravatarAvatar from "@/components/admin/GravatarAvatar";
import ContactPipeline from "@/components/admin/ContactPipeline";
import ContactAppointments from "@/components/admin/ContactAppointments";
import ContactFilesStorage from "@/components/admin/ContactFilesStorage";
import AiSocialLookupDialog from "@/components/admin/AiSocialLookupDialog";
import AiSalesCoachDialog from "@/components/admin/AiSalesCoachDialog";
import AiEmailWriterDialog from "@/components/admin/AiEmailWriterDialog";
import { buildProfileSignature, buildProfileSignatureBlock } from "@/lib/buildProfileSignature";

// X/Twitter icon
const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor">
    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 00-.79-.05A6.34 6.34 0 003.15 15.2a6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.34-6.34V8.73a8.19 8.19 0 004.76 1.52v-3.4a4.85 4.85 0 01-1-.16z" />
  </svg>
);

const CLIENT_CARDS = [
  { key: "contact_info", label: "Contact Info" },
  { key: "notes", label: "Notes" },
  { key: "tasks", label: "Tasks" },
  { key: "task_flows", label: "Task Flows" },
  { key: "portal_access", label: "Portal Access" },
  { key: "stripe_card", label: "Stripe Card on File" },
  { key: "payments", label: "Payments" },
  { key: "events", label: "Events" },
];

const FALLBACK_CLIENT_TYPES = [
  { value: "lead", label: "Lead", color: "#3b82f6" },
  { value: "booked", label: "Booked", color: "#22c55e" },
  { value: "current", label: "Current Contact", color: "#8b5cf6" },
  { value: "past", label: "Past Contact", color: "#6b7280" },
];

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  notes: string | null;
  client_type: string;
  source?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  x_handle?: string | null;
  linkedin?: string | null;
  address?: string | null;
  owner_user_id?: string | null;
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
  { value: "call", label: "Phone Call", icon: Phone, accent: "var(--icon-sage)", textClass: "text-emerald-700" },
  { value: "email", label: "Email", icon: Mail, accent: "var(--icon-sky)", textClass: "text-blue-600" },
  { value: "text", label: "Text", icon: MessageSquare, accent: "var(--icon-lavender)", textClass: "text-purple-600" },
  { value: "voicemail", label: "Voicemail", icon: Voicemail, accent: "var(--icon-champagne)", textClass: "text-amber-700" },
  { value: "instagram", label: "Instagram DM", icon: Instagram, accent: "330 70% 55%", textClass: "text-pink-600" },
  { value: "facebook", label: "Facebook DM", icon: Facebook, accent: "214 89% 52%", textClass: "text-blue-700" },
  { value: "x", label: "X DM", icon: XIcon, accent: "0 0% 20%", textClass: "text-foreground" },
  { value: "linkedin", label: "LinkedIn DM", icon: Linkedin, accent: "210 96% 40%", textClass: "text-blue-800" },
  { value: "other", label: "Other", icon: FileText, accent: "var(--icon-champagne)", textClass: "text-amber-700" },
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
  const { orgId } = useOrgId();
  const { addons } = useOrgAddons();
  const [client, setClient] = useState<Client | null>(null);
  const [deleteProgress, setDeleteProgress] = useState<{ current: number; total: number; label: string } | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [showAddTrip, setShowAddTrip] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({ first_name: "", last_name: "", email: "", phone: "", notes: "", client_type: "lead", source: "", location: "", company_name: "", instagram: "", facebook: "", x_handle: "", linkedin: "", tiktok: "", website: "", address: "", owner_user_id: "" });
  const [orgMembers, setOrgMembers] = useState<{ user_id: string; full_name: string; avatar_url?: string | null; email?: string | null }[]>([]);
  // Social DM dialog state
  const [socialDm, setSocialDm] = useState<{ platform: "instagram" | "facebook" | "x" | "linkedin"; handle: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const { hiddenCards, toggleCard, isVisible } = useCardPreferences("client_detail", CLIENT_CARDS);
  const [clientTypes, setClientTypes] = useState<{ value: string; label: string; color: string }[]>([]);
  const [notes, setNotes] = useState<ClientNote[]>([]);
  const [noteUserNames, setNoteUserNames] = useState<Record<string, string>>({});
  const [showNotes, setShowNotes] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteForm, setNoteForm] = useState({ content: "", comm_type: "other", subject: "" });
  const [postingNote, setPostingNote] = useState(false);
  const [noteSearch, setNoteSearch] = useState("");
  const [previewEmail, setPreviewEmail] = useState<{ subject: string; body: string; from: string; to: string; cc?: string; date: string; direction: string } | null>(null);

  // Connected inbox state
  const [hasConnectedInbox, setHasConnectedInbox] = useState(false);

  // Vendor groups this contact belongs to
  const [vendorGroups, setVendorGroups] = useState<{ id: string; name: string }[]>([]);

  // Synced emails for this client (merged into notes timeline)
  interface SyncedEmail {
    id: string;
    subject: string | null;
    body: string | null;
    sender: string;
    recipient: string;
    direction: string;
    opens_count: number;
    clicks_count: number;
    last_opened_at: string | null;
    last_clicked_at: string | null;
    sent_at: string | null;
    received_at: string | null;
    created_at: string;
  }
  const [syncedEmails, setSyncedEmails] = useState<SyncedEmail[]>([]);

  interface ChatMsg {
    id: string;
    content: string;
    sender_role: string;
    created_at: string;
  }
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);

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
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [composeTagId, setComposeTagId] = useState<string | null>(null);
  const [showAiWriter, setShowAiWriter] = useState(false);

  // Email signature
  const [emailSignature, setEmailSignature] = useState<string>("");
  const [alwaysIncludeSignature, setAlwaysIncludeSignature] = useState(false);
  const [includeSignature, setIncludeSignature] = useState(false);

  // Stripe card on file
  const [hasStripeKey, setHasStripeKey] = useState(false);
  const [cardInfo, setCardInfo] = useState<{ has_card: boolean; last4?: string; brand?: string; exp_month?: number; exp_year?: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState(false);

  const [sendingInvite, setSendingInvite] = useState(false);
  const [showAiSocialLookup, setShowAiSocialLookup] = useState(false);
  const [showAiSalesCoach, setShowAiSalesCoach] = useState(false);

  // Flow enrollments
  interface FlowEnrollment {
    id: string;
    flow_id: string;
    status: string;
    triggered_at: string | null;
    exit_reason?: string | null;
    flow_name: string;
  }
  const [flowEnrollments, setFlowEnrollments] = useState<FlowEnrollment[]>([]);
  const [pastFlowEnrollments, setPastFlowEnrollments] = useState<FlowEnrollment[]>([]);
  const [removingEnrollment, setRemovingEnrollment] = useState<string | null>(null);
  const [restartingEnrollment, setRestartingEnrollment] = useState<string | null>(null);
  const [availableFlows, setAvailableFlows] = useState<{ id: string; name: string }[]>([]);
  const [showEnrollPopover, setShowEnrollPopover] = useState(false);
  const [enrollingFlowId, setEnrollingFlowId] = useState<string | null>(null);
  const fetchData = async () => {
    if (!clientId) return;
    // Fetch client types from DB
    const { data: dbTypes } = await (supabase.from("client_types" as any).select("key, label, color").eq("org_id", orgId).order("sort_order") as any);
    if (dbTypes && dbTypes.length > 0) {
      setClientTypes(dbTypes.map((t: any) => ({ value: t.key, label: t.label, color: t.color })));
    } else {
      setClientTypes(FALLBACK_CLIENT_TYPES);
    }
    if (!clientId) return;
    const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
    if (c) {
      setClient(c as unknown as Client);
      if (!(c as any).is_read) {
        await supabase.from("clients").update({ is_read: true } as any).eq("id", clientId);
      }
    }
    // Fetch org members for owner dropdown
    if (orgId) {
      const { data: roles } = await (supabase.from("user_roles" as any).select("user_id").eq("org_id", orgId).in("role", ["admin", "staff"]) as any);
      const userIds = [...new Set((roles || []).map((r: any) => r.user_id))] as string[];
      if (userIds.length > 0) {
        const { data: profiles } = await supabase.from("profiles").select("id, full_name, first_name, last_name, avatar_url, email").in("id", userIds);
        setOrgMembers((profiles || []).map((p: any) => ({ user_id: p.id, full_name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown", avatar_url: p.avatar_url, email: p.email })));
      }
    }
    const { data: primaryTrips } = await supabase.from("trips").select("*").eq("client_id", clientId).eq("org_id", orgId).order("start_date", { ascending: false });
    const { data: linkedRows } = await supabase.from("trip_clients").select("trip_id").eq("client_id", clientId);
    const linkedTripIds = (linkedRows || []).map((r) => r.trip_id);
    let associatedTrips: any[] = [];
    if (linkedTripIds.length > 0) {
      const { data: at } = await supabase.from("trips").select("*").in("id", linkedTripIds).eq("org_id", orgId);
      associatedTrips = at || [];
    }
    const allTrips = [...(primaryTrips || []), ...associatedTrips];
    const seen = new Set<string>();
    const deduped = allTrips.filter((t) => { if (seen.has(t.id)) return false; seen.add(t.id); return true; });
    deduped.sort((a, b) => (b.start_date || "").localeCompare(a.start_date || ""));
    setTrips(deduped as Trip[]);
    const { data: cc } = await supabase.from("client_comments").select("*").eq("client_id", clientId).order("created_at", { ascending: false });
    const notesList = (cc as ClientNote[]) || [];
    setNotes(notesList);

    // Resolve user names for notes
    const uniqueUserIds = [...new Set(notesList.map(n => n.user_id).filter(Boolean))];
    if (uniqueUserIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, first_name, last_name")
        .in("id", uniqueUserIds);
      const nameMap: Record<string, string> = {};
      (profiles || []).forEach((p: any) => {
        nameMap[p.id] = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || "Unknown";
      });
      setNoteUserNames(nameMap);
    }
    // Fetch flow enrollments — active ones shown prominently, past ones in history
    const { data: enrollments } = await supabase
      .from("flow_enrollments")
      .select("id, flow_id, status, triggered_at, exit_reason, flows(name)")
      .eq("entity_id", clientId)
      .eq("entity_type", "contact");
    const allEnrollments = (enrollments || []).map((e: any) => ({
      id: e.id,
      flow_id: e.flow_id,
      status: e.status,
      triggered_at: e.triggered_at,
      exit_reason: e.exit_reason,
      flow_name: e.flows?.name || "Unknown Flow",
    }));
    setFlowEnrollments(allEnrollments.filter((e: any) => e.status === "active"));
    setPastFlowEnrollments(allEnrollments.filter((e: any) => ["completed", "exited"].includes(e.status)));

    // Fetch available live flows for manual enrollment
    const { data: allFlows } = await (supabase.from("flows") as any)
      .select("id, name")
      .eq("org_id", orgId)
      .eq("status", "live")
      .order("name");
    const enrolledFlowIds = new Set((enrollments || []).map((e: any) => e.flow_id));
    setAvailableFlows((allFlows || []).filter((f: any) => !enrolledFlowIds.has(f.id)));

    // Check for connected email accounts
    const { data: emailAccounts } = await supabase
      .from("connected_email_accounts")
      .select("id")
      .eq("is_active", true)
      .limit(1);
    setHasConnectedInbox(!!(emailAccounts && emailAccounts.length > 0));

    // Fetch synced emails for this client
    const { data: emailsData } = await supabase
      .from("emails")
      .select("id, subject, body, sender, recipient, direction, opens_count, clicks_count, last_opened_at, last_clicked_at, sent_at, received_at, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });
    setSyncedEmails((emailsData as SyncedEmail[]) || []);

    // Fetch chat messages for this contact
    const { data: chatData } = await (supabase.from("chat_messages") as any)
      .select("id, content, sender_role, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false });
    setChatMessages((chatData as ChatMsg[]) || []);
  };

  const restartFlowEnrollment = async (enrollment: { id: string; flow_id: string; flow_name: string }) => {
    if (!clientId) return;
    setRestartingEnrollment(enrollment.id);
    try {
      // 1. Delete ALL existing step runs for this enrollment (a unique constraint
      // prevents creating a second enrollment row for the same flow+entity, so we
      // reuse the existing row and just reset it).
      await supabase.from("flow_step_runs").delete().eq("enrollment_id", enrollment.id);

      // 2. Fetch live steps for the flow
      const { data: steps } = await (supabase.from("flow_steps") as any)
        .select("id, delay_days, delay_time, sort_order")
        .eq("flow_id", enrollment.flow_id)
        .eq("status", "live")
        .order("sort_order");

      // 3. Reset the existing enrollment back to active with a fresh trigger time
      const { error: updErr } = await (supabase.from("flow_enrollments") as any)
        .update({
          status: "active",
          exit_reason: null,
          triggered_at: new Date().toISOString(),
        })
        .eq("id", enrollment.id);
      if (updErr) throw updErr;

      // 4. Schedule step runs
      if (steps && steps.length > 0) {
        const now = new Date();
        const stepRuns = steps.map((step: any) => {
          const scheduled = new Date(now);
          scheduled.setDate(scheduled.getDate() + (step.delay_days || 0));
          if (step.delay_time) { const [h, m] = step.delay_time.split(":"); scheduled.setHours(parseInt(h), parseInt(m), 0, 0); }
          return { enrollment_id: enrollment.id, step_id: step.id, scheduled_at: scheduled.toISOString(), status: "scheduled" };
        });
        await (supabase.from("flow_step_runs") as any).insert(stepRuns);
      }

      toast.success(`Restarted "${enrollment.flow_name}"`);
      fetchData();
    } catch (e: any) {
      toast.error(e?.message || "Failed to restart flow");
    } finally {
      setRestartingEnrollment(null);
    }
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

  useEffect(() => { fetchData(); }, [clientId, orgId]);
  useEffect(() => { if (clientId) fetchCardInfo(clientId); }, [clientId]);

  // Vendor group memberships for this contact
  useEffect(() => {
    if (!clientId) return;
    (async () => {
      const { data } = await (supabase.from("vendor_contacts" as any)
        .select("vendor_id, vendors:vendor_id (id, name)")
        .eq("client_id", clientId) as any);
      const groups = (data || [])
        .map((r: any) => r.vendors)
        .filter((v: any) => v && v.id)
        .map((v: any) => ({ id: v.id, name: v.name }));
      setVendorGroups(groups);
    })();
  }, [clientId]);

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
      first_name: client.first_name || "",
      last_name: client.last_name || "",
      email: client.email || "",
      phone: client.phone || "",
      notes: client.notes || "",
      client_type: client.client_type || "lead",
      source: (client as any).source || "",
      location: (client as any).location || "",
      company_name: (client as any).company_name || "",
      instagram: (client as any).instagram || "",
      facebook: (client as any).facebook || "",
      x_handle: (client as any).x_handle || "",
      linkedin: (client as any).linkedin || "",
      tiktok: (client as any).tiktok || "",
      website: (client as any).website || "",
      address: (client as any).address || "",
      owner_user_id: (client as any).owner_user_id || "",
    });
    setShowEdit(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) return;
    setSaving(true);
    try {
      const { error } = await (supabase.from("clients").update({
        first_name: (editForm.first_name || "").trim(),
        last_name: (editForm.last_name || "").trim() || null,
        email: (editForm.email || "").trim() || null,
        phone: (editForm.phone || "").trim() || null,
        notes: (editForm.notes || "").trim() || null,
        client_type: editForm.client_type as any,
        source: (editForm.source || "").trim() || null,
        location: (editForm.location || "").trim() || null,
        company_name: (editForm.company_name || "").trim() || null,
        instagram: (editForm.instagram || "").trim() || null,
        facebook: (editForm.facebook || "").trim() || null,
        x_handle: (editForm.x_handle || "").trim() || null,
        linkedin: (editForm.linkedin || "").trim() || null,
        tiktok: (editForm.tiktok || "").trim() || null,
        website: (editForm.website || "").trim() || null,
        address: (editForm.address || "").trim() || null,
        owner_user_id: editForm.owner_user_id || null,
      } as any).eq("id", clientId) as any);
      if (error) {
        console.error("Contact save error:", error);
        toast.error(`Failed to update contact: ${error.message || error.details || "Unknown error"}`);
      } else {
        toast.success("Contact updated");
        setShowEdit(false);
        fetchData();
        // Trigger flow processing if client_type changed (org-scoped)
        if (editForm.client_type !== client?.client_type) {
          const { data: orgId } = await supabase.rpc("get_user_org_id");
          if (orgId) {
            supabase.functions.invoke("process-flows", { body: { org_id: orgId } }).catch(() => {});
          }
        }
      }
    } catch (err: any) {
      console.error("Contact save exception:", err);
      toast.error(`Failed to update contact: ${err?.message || "Unexpected error"}`);
    } finally {
      setSaving(false);
    }
  };

  // Load profile-based email signature + user always-on preference
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: profData } = await (supabase
        .from("profiles")
        .select("first_name, last_name, full_name, email, phone, mobile_phone, phone_extension, job_title, company_name, website, avatar_url, always_include_signature")
        .eq("id", user.id)
        .maybeSingle() as any);
      const html = buildProfileSignature(profData as any);
      setEmailSignature(html);
      setAlwaysIncludeSignature(!!(profData as any)?.always_include_signature);
    })();
  }, [user]);

  const openCompose = async (mode: "email" | "sms") => {
    setComposeMode(mode);
    setComposeSubject("");
    setComposeBody("");
    setComposeFile(null);
    setShowTemplates(false);
    setComposeTagId(null);
    setIncludeSignature(mode === "email" && alwaysIncludeSignature && !!emailSignature);
    // Fetch message templates
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body").eq("org_id", orgId).eq("channel", mode).order("name") as any);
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
    if (composeFile && composeMode === "email" && !hasConnectedInbox) {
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
      const { data: urlData } = await supabase.storage.from("comm-attachments").createSignedUrl(path, 60 * 60 * 24 * 365);
      fileUrl = urlData?.signedUrl || null;
      fileName = composeFile.name;
      setUploadingFile(false);
    }

    // Build outgoing body — optionally append auto-generated profile signature for emails
    const sigHtml = (composeMode === "email" && includeSignature && emailSignature.trim())
      ? `<br/><br/>--<br/>${emailSignature}`
      : "";
    const outgoingBody = composeMode === "email" ? `${composeBody}${sigHtml}` : composeBody;
    const plainBody = htmlToPlain(outgoingBody);

    if (composeMode === "email" && client.email) {
      if (hasConnectedInbox) {
        // Send via unified API through edge function
        try {
          const sendPayload: Record<string, unknown> = {
            to: [client.email],
            subject: composeSubject,
            body: outgoingBody,
            client_id: clientId,
          };

          // Include attachment if present
          if (fileUrl && fileName) {
            sendPayload.attachments = [{
              url: fileUrl,
              filename: fileName,
              content_type: composeFile?.type || "application/octet-stream",
            }];
          }

          const { data, error } = await supabase.functions.invoke("send-email", {
            body: sendPayload,
          });
          if (error) {
            // Try to read the underlying response body for a clearer message
            let detail = error.message || "Unknown error";
            try {
              const ctx: any = (error as any).context;
              if (ctx?.json) {
                const j = await ctx.json();
                detail = j?.error || j?.details?.error?.message || detail;
              } else if (ctx?.text) {
                detail = (await ctx.text()) || detail;
              }
            } catch { /* ignore */ }
            throw new Error(detail);
          }
          if (data?.error) throw new Error(data.error);
          toast.success("Email sent via connected inbox");
        } catch (err: any) {
          console.error("Send email error:", err);
          toast.error(`Failed to send: ${err?.message || "connected inbox error"}`);
          setComposeSending(false);
          return;
        }

        // Attachment is already included in the email sent via Nylas and stored in the emails table
        // No separate note needed — the email record has full tracking stats
      } else {
        // Fallback: open default email client
        const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
        await copyAndOpenMailto({ to: client.email, subject: composeSubject, htmlBody: outgoingBody });
        toast.success("Formatted email copied — paste into your email body");
      }
    } else if (composeMode === "sms" && client.phone) {
      if (addons.communication_hub) {
        try {
          const { data, error } = await supabase.functions.invoke("send-sms", {
            body: { to: client.phone, body: plainBody, client_id: clientId },
          });
          if (error) throw error;
          if (data?.error) throw new Error(data.error);
          toast.success("Message sent via Twilio!");
        } catch (e: any) {
          toast.error(e.message || "Failed to send message");
          setComposeSending(false);
          return;
        }
      } else {
        const smsBody = plainBody ? `?body=${encodeURIComponent(plainBody)}` : "";
        window.open(`sms:${client.phone}${smsBody}`, "_blank");
      }
    }

    // Log as note for non-connected flows (connected inbox stores email body in emails table)
    if (!hasConnectedInbox || composeMode !== "email") {
      const noteContent = composeMode === "email"
        ? `${composeSubject ? `Subject: ${composeSubject}\n\n` : ""}${outgoingBody}`
        : outgoingBody;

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
      }
    }

    fetchData();

    // Apply tag if selected
    if (composeTagId && clientId) {
      await applyTagToContacts(composeTagId, [clientId]);
    }

    setComposeSending(false);
    setComposeMode(null);
    const action = hasConnectedInbox && composeMode === "email" ? "sent" : "opened & logged as note";
    toast.success(`${composeMode === "email" ? "Email" : "Message"} ${action}${composeTagId ? " + tag applied" : ""}`);
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setComposeBody(tpl.body);
    if (tpl.subject) setComposeSubject(tpl.subject);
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
      subject: composeSubject.trim() || null,
      body: composeBody,
      channel: composeMode === "email" ? "email" : "sms",
      org_id: orgId,
    });
    setSavingTemplate(false);
    if (error) { toast.error("Failed to save template"); return; }
    toast.success("Saved as template");
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body").eq("org_id", orgId).eq("channel", composeMode).order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const typeConfig = clientTypes.find(t => t.value === client?.client_type);
  const typeLabel = typeConfig?.label || client?.client_type;
  const typeColor = typeConfig?.color || "#6b7280";

  if (!client) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );

  return (
    <>
      <Tabs defaultValue="details" className="w-full">
        <AdminPageHeader
          backTo="/admin/clients"
          backLabel="Contacts"
          tabs={
            <TabsList>
              <TabsTrigger value="details" className="gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Details</span>
              </TabsTrigger>
              <TabsTrigger value="notes" className="gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Notes</span>
              </TabsTrigger>
              <TabsTrigger value="files" className="gap-1.5">
                <FolderOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Files</span>
              </TabsTrigger>
            </TabsList>
          }
        >
          <CardVisibilityToggle cards={CLIENT_CARDS} hiddenCards={hiddenCards} onToggle={toggleCard} />
        </AdminPageHeader>
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Main Content */}
        <div className="flex-1 min-w-0 w-full space-y-6">

          {/* Email delivery warning banners */}
          {(client as any).email_status === "bounced" && (
            <div className="flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
              <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />
              <div>
                <p className="font-medium text-destructive">Email Bounced</p>
                <p className="text-muted-foreground">Emails to this contact are bouncing. The address may be invalid or the mailbox is full.</p>
              </div>
            </div>
          )}
          {(client as any).email_status === "send_failed" && (
            <div className="flex items-center gap-3 rounded-xl border border-orange-400/30 bg-orange-50 dark:bg-orange-950/20 p-4 text-sm">
              <AlertTriangle className="w-5 h-5 text-orange-500 shrink-0" />
              <div>
                <p className="font-medium text-orange-700 dark:text-orange-400">Email Send Failed</p>
                <p className="text-muted-foreground">The last email to this contact failed to send. Please check the email address and try again.</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto shrink-0"
                onClick={async () => {
                  await supabase.from("clients").update({ email_status: "valid" } as any).eq("id", clientId!);
                  fetchData();
                  toast.success("Status cleared");
                }}
              >
                Dismiss
              </Button>
            </div>
          )}
          {(client as any).email_status === "unsubscribed" && (
            <div className="flex items-center gap-3 rounded-xl border border-orange-400/30 bg-orange-50 dark:bg-orange-950/20 p-4 text-sm">
              <XCircle className="w-5 h-5 text-orange-500 shrink-0" />
              <div>
                <p className="font-medium text-orange-700 dark:text-orange-400">Unsubscribed</p>
                <p className="text-muted-foreground">This contact has unsubscribed from marketing emails. You cannot send them emails until they resubscribe.</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto shrink-0"
                onClick={async () => {
                  if (!window.confirm("Are you sure you want to resubscribe this contact? They previously opted out of emails.")) return;
                  await supabase.from("clients").update({ email_status: "active" } as any).eq("id", clientId!);
                  fetchData();
                  toast.success("Contact resubscribed");
                }}
              >
                Resubscribe
              </Button>
            </div>
          )}

          {/* Pipeline Stepper */}
          <ContactPipeline
            clientId={clientId!}
            clientType={client.client_type}
            currentStageId={(client as any).pipeline_stage_id || null}
            orgId={orgId}
            onStageChange={(stageId) => setClient(prev => prev ? { ...prev, pipeline_stage_id: stageId } as any : null)}
          />

          {/* Contact Identity Card — always visible above tabs */}
          {isVisible("contact_info") && (
          <div className="rounded-xl border bg-card p-6 space-y-5 mt-6">
            {vendorGroups.length > 0 && (
              <div className="rounded-lg border-l-4 border-amber-500 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 flex items-start gap-3">
                <Building2 className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
                    This Contact is Part of a Company Group
                  </p>
                  <p className="text-xs text-amber-800 dark:text-amber-200 mt-0.5">
                    Linked to:{" "}
                    {vendorGroups.map((v, i) => (
                      <span key={v.id}>
                        <Link to={`/admin/companies/${v.id}`} className="font-medium underline hover:no-underline">
                          {v.name}
                        </Link>
                        {i < vendorGroups.length - 1 ? ", " : ""}
                      </span>
                    ))}
                  </p>
                </div>
              </div>
            )}
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 space-y-3">
                <div className="flex items-center gap-3">
                  <GravatarAvatar email={client.email} name={`${client.first_name} ${client.last_name}`} size={48} fallbackColor={typeColor} strokeColor={typeColor} />
                  <div>
                    <h1 className="text-xl font-semibold text-foreground">
                      {client.first_name} {client.last_name}
                    </h1>
                    <span
                      className="text-xs font-semibold tracking-widest uppercase px-2 py-0.5 rounded-full mt-1 inline-block"
                      style={{ backgroundColor: `${typeColor}20`, color: typeColor }}
                    >
                      {typeLabel}
                    </span>
                  </div>
                </div>
                
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  {client.email && (
                    <span className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5" /> {client.email}
                    </span>
                  )}
                  {client.phone && (
                    <span className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" /> {formatPhone(client.phone)}
                    </span>
                  )}
                  {(client as any).address && (
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" /> {(client as any).address}
                    </span>
                  )}
                  {(client as any).source && (
                    <span className="text-xs">Source: {(client as any).source}</span>
                  )}
                </div>

                {/* Social Handles */}
                <div className="flex flex-wrap items-center gap-2">
                  {(client as any).instagram && (
                    <button
                      onClick={() => setSocialDm({ platform: "instagram", handle: (client as any).instagram })}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-[#E1306C]/10 text-[#E1306C] hover:bg-[#E1306C]/20 transition-colors"
                    >
                      <Instagram className="w-3.5 h-3.5" />
                      @{(client as any).instagram.replace("@", "")}
                    </button>
                  )}
                  {(client as any).facebook && (
                    <button
                      onClick={() => setSocialDm({ platform: "facebook", handle: (client as any).facebook })}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-[#1877F2]/10 text-[#1877F2] hover:bg-[#1877F2]/20 transition-colors"
                    >
                      <Facebook className="w-3.5 h-3.5" />
                      {(client as any).facebook}
                    </button>
                  )}
                  {(client as any).x_handle && (
                    <button
                      onClick={() => setSocialDm({ platform: "x", handle: (client as any).x_handle })}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-foreground/10 text-foreground hover:bg-foreground/20 transition-colors"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                      @{(client as any).x_handle.replace("@", "")}
                    </button>
                  )}
                  {(client as any).linkedin && (
                    <button
                      onClick={() => setSocialDm({ platform: "linkedin", handle: (client as any).linkedin })}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-[#0A66C2]/10 text-[#0A66C2] hover:bg-[#0A66C2]/20 transition-colors"
                    >
                      <Linkedin className="w-3.5 h-3.5" />
                      {(client as any).linkedin}
                    </button>
                  )}
                  {(client as any).tiktok && (
                    <button
                      onClick={() => {
                        const handle = (client as any).tiktok.replace("@", "");
                        window.open(`https://www.tiktok.com/@${handle}`, "_blank");
                        if (user && clientId) {
                          supabase.from("client_comments").insert({
                            client_id: clientId,
                            user_id: user.id,
                            content: `Opened TikTok DM for @${handle}`,
                            comm_type: "other" as any,
                            subject: `TikTok DM to @${handle}`,
                          } as any).then(() => fetchData());
                        }
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-foreground/10 text-foreground hover:bg-foreground/20 transition-colors"
                    >
                      <TikTokIcon className="w-3.5 h-3.5" />
                      @{(client as any).tiktok.replace("@", "")}
                    </button>
                  )}
                  {(client as any).website && (
                    <a
                      href={(client as any).website.startsWith("http") ? (client as any).website : `https://${(client as any).website}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground hover:bg-muted/80 transition-colors"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      {(client as any).website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {!((client as any).instagram && (client as any).facebook && (client as any).x_handle && (client as any).linkedin) && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-muted text-muted-foreground hover:bg-muted/80 transition-colors">
                          <Search className="w-3 h-3" />
                          Find Socials
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-72 p-2">
                        <p className="text-xs text-muted-foreground mb-2 px-1">Search for <strong>{client.first_name} {client.last_name}</strong></p>
                        <div className="space-y-1">
                          {!(client as any).instagram && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${client.first_name} ${client.last_name} ${(client as any).company_name || ""} site:instagram.com`)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-accent transition-colors">
                              <Instagram className="w-4 h-4 text-[#E1306C]" /> Find on Instagram <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />
                            </a>
                          )}
                          {!(client as any).facebook && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${client.first_name} ${client.last_name} ${(client as any).company_name || ""} site:facebook.com`)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-accent transition-colors">
                              <Facebook className="w-4 h-4 text-[#1877F2]" /> Find on Facebook <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />
                            </a>
                          )}
                          {!(client as any).x_handle && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${client.first_name} ${client.last_name} ${(client as any).company_name || ""} site:x.com`)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-accent transition-colors">
                              <XIcon className="w-4 h-4" /> Find on X <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />
                            </a>
                          )}
                          {!(client as any).linkedin && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${client.first_name} ${client.last_name} ${(client as any).company_name || ""} site:linkedin.com`)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-accent transition-colors">
                              <Linkedin className="w-4 h-4 text-[#0A66C2]" /> Find on LinkedIn <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />
                            </a>
                          )}
                          {!(client as any).tiktok && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${client.first_name} ${client.last_name} ${(client as any).company_name || ""} site:tiktok.com`)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-accent transition-colors">
                              <TikTokIcon className="w-4 h-4" /> Find on TikTok <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />
                            </a>
                          )}
                          {!(client as any).website && (
                            <a href={`https://www.google.com/search?q=${encodeURIComponent(`${client.first_name} ${client.last_name} ${(client as any).company_name || ""} contact`)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-2 py-1.5 rounded-md text-sm hover:bg-accent transition-colors">
                              <Globe className="w-4 h-4 text-muted-foreground" /> Find Website / Contact Page <ExternalLink className="w-3 h-3 ml-auto text-muted-foreground" />
                            </a>
                          )}
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                  {!(client.instagram && client.facebook && client.x_handle && client.linkedin && client.notes) && (
                    <button
                      onClick={() => setShowAiSocialLookup(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      AI Lookup
                      <span className="inline-flex items-center gap-0.5 px-1 py-0 rounded bg-white/20 text-[9px] font-bold">
                        <Zap className="w-2 h-2" />1
                      </span>
                    </button>
                  )}
                </div>
                
                {client.notes && (
                  <p className="text-sm text-muted-foreground italic border-l-2 border-border pl-3">{client.notes}</p>
                )}
                
                <div className="pt-2">
                  <TagPicker entityType="contact" entityId={clientId!} />
                </div>
              </div>

              {/* Owner badge — top right (click to change) */}
              {(() => {
                const ownerId = (client as any).owner_user_id as string | null | undefined;
                const owner = ownerId ? orgMembers.find(m => m.user_id === ownerId) : null;
                const name = owner?.full_name || (ownerId ? "Unknown" : "Unassigned");
                const handleAssign = async (newOwnerId: string | null) => {
                  const { error } = await (supabase.from("clients").update({ owner_user_id: newOwnerId } as any).eq("id", clientId!) as any);
                  if (error) {
                    toast.error(`Failed to update owner: ${error.message}`);
                  } else {
                    toast.success(newOwnerId ? "Owner updated" : "Owner removed");
                    fetchData();
                  }
                };
                return (
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex items-center gap-2 shrink-0 rounded-full border border-white/30 bg-white/20 backdrop-blur-md pl-1 pr-3 py-1 shadow-sm hover:bg-white/30 hover:border-white/40 transition-all cursor-pointer"
                        title={`Owner: ${name} — click to change`}
                      >
                        {owner?.avatar_url ? (
                          <img src={owner.avatar_url} alt={name} className="w-7 h-7 rounded-full object-cover shrink-0" />
                        ) : (
                          <GravatarAvatar
                            email={owner?.email || null}
                            name={name}
                            size={28}
                            className="rounded-full"
                          />
                        )}
                        <div className="flex flex-col leading-tight text-left">
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Owner</span>
                          <span className="text-xs font-medium text-foreground truncate max-w-[140px]">{name}</span>
                        </div>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent align="end" className="w-64 p-1">
                      <div className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">Assign owner</div>
                      <div className="max-h-72 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => handleAssign(null)}
                          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-left text-sm hover:bg-muted ${!ownerId ? "bg-muted/50" : ""}`}
                        >
                          <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center text-muted-foreground text-xs">—</div>
                          <span>Unassigned</span>
                        </button>
                        {orgMembers.map((m) => (
                          <button
                            key={m.user_id}
                            type="button"
                            onClick={() => handleAssign(m.user_id)}
                            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-left text-sm hover:bg-muted ${ownerId === m.user_id ? "bg-muted/50" : ""}`}
                          >
                            {m.avatar_url ? (
                              <img src={m.avatar_url} alt={m.full_name} className="w-7 h-7 rounded-full object-cover shrink-0" />
                            ) : (
                              <GravatarAvatar email={m.email || null} name={m.full_name} size={28} className="rounded-full" />
                            )}
                            <span className="truncate">{m.full_name}</span>
                          </button>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                );
              })()}
            </div>

            {/* Action Buttons Row */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border">
              {client.email && (client as any).email_status !== "unsubscribed" && (
                <Button variant="outline" size="sm" onClick={() => openCompose("email")} className="gap-1.5 flex-1 sm:flex-none min-w-0">
                  <Mail className="w-3.5 h-3.5 shrink-0" /> Email
                </Button>
              )}
              {client.email && (client as any).email_status === "unsubscribed" && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" size="sm" disabled className="gap-1.5 opacity-50 flex-1 sm:flex-none min-w-0">
                        <XCircle className="w-3.5 h-3.5 shrink-0" /> Email
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent><p>This contact has unsubscribed from emails</p></TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {client.phone && (
                <>
                  <Button variant="outline" size="sm" onClick={() => openCompose("sms")} className="gap-1.5 flex-1 sm:flex-none min-w-0">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" /> Text
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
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
                    className="gap-1.5 flex-1 sm:flex-none min-w-0"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" /> Call
                  </Button>
                </>
              )}
              <button
                onClick={() => setShowAiSalesCoach(true)}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 transition-colors shadow-sm whitespace-nowrap basis-full sm:basis-auto"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                AI Sales Coach
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-bold">
                  <Zap className="w-2.5 h-2.5" />1
                </span>
              </button>
              <div className="hidden sm:block flex-1" />
              <Button variant="ghost" size="sm" onClick={openEdit} className="gap-1.5 flex-1 sm:flex-none">
                <Pencil className="w-3.5 h-3.5 shrink-0" /> Edit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  if (!window.confirm("Delete this contact and all associated data? This cannot be undone.")) return;
                  const steps: Array<{ label: string; run: () => Promise<any> }> = [
                    { label: "Removing flow enrollments…", run: () => (supabase.from("flow_enrollments" as any) as any).delete().eq("entity_id", clientId!).eq("entity_type", "contact") },
                    { label: "Removing event to-dos…", run: () => (supabase.from("event_todos" as any) as any).delete().eq("assigned_client_id", clientId!) },
                    { label: "Removing tags…", run: () => (supabase.from("contact_tags" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing lead tags…", run: () => (supabase.from("sa_client_tags" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing notes & comments…", run: () => (supabase.from("client_comments" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing chat messages…", run: () => (supabase.from("chat_messages" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing emails…", run: () => (supabase.from("emails" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing form submissions…", run: () => (supabase.from("form_submissions" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing payments…", run: () => (supabase.from("payments" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing message history…", run: () => (supabase.from("sms_log" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing call history…", run: () => (supabase.from("call_log" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing to-dos…", run: () => (supabase.from("todos" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Unlinking from events…", run: () => (supabase.from("trip_clients" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Removing owned events…", run: () => (supabase.from("trips" as any) as any).delete().eq("client_id", clientId!) },
                    { label: "Deleting contact record…", run: async () => {
                        const { error } = await supabase.from("clients").delete().eq("id", clientId!);
                        if (error) throw error;
                      } },
                  ];
                  setDeleteProgress({ current: 0, total: steps.length, label: "Starting…" });
                  try {
                    for (let i = 0; i < steps.length; i++) {
                      setDeleteProgress({ current: i, total: steps.length, label: steps[i].label });
                      await steps[i].run();
                    }
                    setDeleteProgress({ current: steps.length, total: steps.length, label: "Done" });
                    toast.success("Contact deleted");
                    navigate("/admin/clients");
                  } catch (e: any) {
                    console.error("Delete client error:", e);
                    toast.error("Failed to delete contact: " + (e.message || "Unknown error"));
                    setDeleteProgress(null);
                  }
                }}
                className="gap-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
          )}


            {/* === DETAILS TAB === */}
            <TabsContent value="details" className="space-y-6 mt-4">
              <CustomFieldsCard entityType="contact" entityId={clientId} entityClassification={client?.client_type} />
              <ContactAppointments clientId={clientId!} clientEmail={client?.email} clientName={client ? `${client.first_name} ${client.last_name || ""}`.trim() : undefined} />

              <div className="space-y-6">
                  {isVisible("tasks") && clientId && (
                    <div className="rounded-xl border bg-card p-6">
                      <ContactTodos clientId={clientId} onTaskCompleted={fetchData} />
                    </div>
                  )}

                  {isVisible("task_flows") && clientId && (
                    <div className="rounded-xl border bg-card p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Zap className="w-4 h-4 text-primary" />
                          </div>
                          <div>
                            <p className="text-sm font-medium">Task Flows</p>
                            <p className="text-xs text-muted-foreground">Automations this contact is enrolled in</p>
                          </div>
                        </div>
                        <Popover open={showEnrollPopover} onOpenChange={setShowEnrollPopover}>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" className="gap-1.5 text-xs" disabled={availableFlows.length === 0}>
                              <Plus className="w-3.5 h-3.5" /> Enroll
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent align="end" className="w-64 p-2">
                            <p className="text-xs font-medium text-muted-foreground px-2 py-1.5">Select a flow</p>
                            <div className="max-h-48 overflow-y-auto space-y-0.5">
                              {availableFlows.map((flow) => (
                                <button
                                  key={flow.id}
                                  disabled={enrollingFlowId === flow.id}
                                  className="w-full flex items-center gap-2 px-2 py-2 text-sm text-left rounded-md hover:bg-muted transition-colors disabled:opacity-50"
                                  onClick={async () => {
                                    setEnrollingFlowId(flow.id);
                                    const { data: steps } = await (supabase.from("flow_steps") as any).select("id, delay_days, delay_time, sort_order").eq("flow_id", flow.id).eq("status", "live").order("sort_order");
                                    const { data: enrollment, error } = await (supabase.from("flow_enrollments") as any).insert({ flow_id: flow.id, entity_id: clientId, entity_type: "contact", status: "active", triggered_at: new Date().toISOString() }).select().single();
                                    if (error) { toast.error("Failed to enroll in flow"); setEnrollingFlowId(null); return; }
                                    if (steps && steps.length > 0 && enrollment) {
                                      const now = new Date();
                                      const stepRuns = steps.map((step: any) => {
                                        const scheduled = new Date(now);
                                        scheduled.setDate(scheduled.getDate() + (step.delay_days || 0));
                                        if (step.delay_time) { const [h, m] = step.delay_time.split(":"); scheduled.setHours(parseInt(h), parseInt(m), 0, 0); }
                                        return { enrollment_id: enrollment.id, step_id: step.id, scheduled_at: scheduled.toISOString(), status: "scheduled" };
                                      });
                                      await (supabase.from("flow_step_runs") as any).insert(stepRuns);
                                    }
                                    setEnrollingFlowId(null); setShowEnrollPopover(false);
                                    toast.success(`Enrolled in "${flow.name}"`); fetchData();
                                  }}
                                >
                                  <Zap className="w-3.5 h-3.5 text-primary shrink-0" />
                                  <span className="truncate">{flow.name}</span>
                                  {enrollingFlowId === flow.id && <Loader2 className="w-3 h-3 animate-spin ml-auto" />}
                                </button>
                              ))}
                              {availableFlows.length === 0 && <p className="text-xs text-muted-foreground px-2 py-3 text-center">No available flows</p>}
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>

                      {flowEnrollments.length === 0 ? (
                        <p className="text-xs text-muted-foreground italic">Not enrolled in any flows.</p>
                      ) : (
                        <div className="space-y-2">
                          {flowEnrollments.map((enrollment) => (
                            <div key={enrollment.id} className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Zap className="w-3.5 h-3.5 text-primary shrink-0" />
                                <Link to={`/admin/flows/${enrollment.flow_id}`} className="text-sm font-medium text-foreground hover:underline truncate">{enrollment.flow_name}</Link>
                                <Badge variant={enrollment.status === "active" ? "default" : "secondary"} className="text-[10px] shrink-0">{enrollment.status}</Badge>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-primary"
                                  disabled={restartingEnrollment === enrollment.id || removingEnrollment === enrollment.id}
                                  title="Restart flow from the beginning"
                                  onClick={() => restartFlowEnrollment(enrollment)}
                                >
                                  {restartingEnrollment === enrollment.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                                </Button>
                                <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive" disabled={removingEnrollment === enrollment.id || restartingEnrollment === enrollment.id}
                                  title="Remove from flow"
                                  onClick={async () => {
                                    setRemovingEnrollment(enrollment.id);
                                    // First update enrollment status to prevent new step runs from being picked up
                                    const { error } = await supabase.from("flow_enrollments").update({ status: "exited" as any, exit_reason: "manually_removed" }).eq("id", enrollment.id);
                                    // Then delete ALL pending step runs (scheduled AND processing) to prevent any from executing
                                    await supabase.from("flow_step_runs").delete().eq("enrollment_id", enrollment.id).in("status", ["scheduled", "processing"]);
                                    setRemovingEnrollment(null);
                                    if (error) { toast.error("Failed to remove from flow"); } else { toast.success("Removed from flow"); fetchData(); }
                                  }}>
                                  {removingEnrollment === enrollment.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {pastFlowEnrollments.length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Past Automations</p>
                          {pastFlowEnrollments.map((enrollment) => (
                            <div key={enrollment.id} className="flex items-center justify-between rounded-lg border border-dashed bg-muted/10 px-3 py-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Zap className="w-3 h-3 text-muted-foreground shrink-0" />
                                <Link to={`/admin/flows/${enrollment.flow_id}`} className="text-sm text-muted-foreground hover:underline truncate">{enrollment.flow_name}</Link>
                                <Badge variant="outline" className="text-[10px] shrink-0">
                                  {enrollment.status === "exited" ? (enrollment.exit_reason === "manually_removed" ? "Removed" : enrollment.exit_reason === "restarted" ? "Restarted" : "Exited") : "Completed"}
                                </Badge>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-primary shrink-0"
                                disabled={restartingEnrollment === enrollment.id}
                                title="Restart this flow"
                                onClick={() => restartFlowEnrollment(enrollment)}
                              >
                                {restartingEnrollment === enrollment.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {isVisible("portal_access") && (
                  <div className="rounded-xl border bg-card p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">Client Portal Access</p>
                          <p className="text-xs text-muted-foreground">Allow this contact to log in and view their events.</p>
                        </div>
                      </div>
                      <Switch
                        checked={(client as any).has_portal_access ?? false}
                        onCheckedChange={async (checked) => {
                          const { error } = await supabase.from("clients").update({ has_portal_access: checked } as any).eq("id", clientId!);
                          if (error) { toast.error("Failed to update portal access"); } else { toast.success(checked ? "Portal access granted" : "Portal access revoked"); fetchData(); }
                        }}
                      />
                    </div>
                    {(client as any).has_portal_access && client.email && (
                      <div className="pt-3 border-t border-border">
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-muted-foreground">
                            {(client as any).portal_invite_sent_at
                              ? `Invitation sent ${new Date((client as any).portal_invite_sent_at).toLocaleDateString()}`
                              : "No invitation sent yet"}
                          </p>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={sendingInvite}
                            onClick={async () => {
                              setSendingInvite(true);
                              try {
                                const { data, error } = await supabase.functions.invoke("invite-contact", { body: { client_id: clientId, portal_only: true } });
                                if (error) throw error;
                                if (data?.error) throw new Error(data.error);
                                toast.success(data?.already_registered ? "Portal access email sent" : "Invitation email sent");
                                fetchData();
                              } catch (err: any) { toast.error(err.message || "Failed to send invitation"); }
                              finally { setSendingInvite(false); }
                            }}
                            className="gap-1.5"
                          >
                            {sendingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                            {(client as any).portal_invite_sent_at ? "Resend Invitation" : "Send Invitation"}
                          </Button>
                        </div>
                      </div>
                    )}
                    <div className="pt-3 border-t border-border">
                      <Link to={`/portal?preview=true&clientId=${clientId}`} className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
                        <Eye className="w-3.5 h-3.5" /> View Portal as this Contact
                      </Link>
                    </div>
                  </div>
                  )}

                  {isVisible("stripe_card") && hasStripeKey && (
                    <div className="rounded-xl border bg-card p-5 space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-violet-500/10 flex items-center justify-center">
                          <CreditCard className="w-4 h-4 text-violet-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">Card on File</p>
                          <p className="text-xs text-muted-foreground">Saved payment method for this contact</p>
                        </div>
                      </div>
                      {loadingCard ? (
                        <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="w-3 h-3 animate-spin" /> Checking...</p>
                      ) : cardInfo?.has_card ? (
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-mono bg-muted px-3 py-1.5 rounded-lg text-foreground">
                            {cardInfo.brand?.toUpperCase()} •••• {cardInfo.last4}
                            {cardInfo.exp_month && ` — ${cardInfo.exp_month}/${cardInfo.exp_year}`}
                          </span>
                          <Button variant="outline" size="sm" onClick={handleSaveCard} disabled={loadingCard}>Update Card</Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <p className="text-sm text-muted-foreground">No card saved for this contact.</p>
                          <Button size="sm" onClick={handleSaveCard} disabled={loadingCard} className="gap-1.5">
                            <CreditCard className="w-3.5 h-3.5" /> Save Card
                          </Button>
                        </div>
                      )}
                    </div>
                  )}

                  {isVisible("payments") && (
                  <div className="rounded-xl border bg-card p-6">
                    <ClientPayments clientId={clientId!} />
                  </div>
                  )}

                  {isVisible("events") && (
                  <div className="rounded-xl border bg-card p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center">
                          <MapPin className="w-3.5 h-3.5 text-orange-600" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">Events</p>
                          <p className="text-xs text-muted-foreground">{trips.length} event{trips.length !== 1 ? "s" : ""}</p>
                        </div>
                      </div>
                      <Button size="sm" onClick={() => setShowAddTrip(true)} variant="outline" className="gap-1.5">
                        <Plus className="w-3.5 h-3.5" /> New Event
                      </Button>
                    </div>
                    {trips.length === 0 ? (
                      <div className="rounded-lg border-2 border-dashed p-8 text-center">
                        <p className="text-sm text-muted-foreground">No events yet.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {trips.map((trip) => (
                          <Link key={trip.id} to={`/admin/events/${trip.id}`} className="rounded-lg border bg-background p-4 hover:border-primary/50 transition-colors block">
                            <div className="flex items-start justify-between">
                              <div>
                                <h3 className="font-medium text-foreground">{trip.name}</h3>
                                {trip.destination && <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1"><MapPin className="w-3 h-3" /> {trip.destination}</p>}
                                {trip.start_date && <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5"><Calendar className="w-3 h-3" /> {trip.start_date}{trip.end_date ? ` — ${trip.end_date}` : ""}</p>}
                              </div>
                              <Badge variant="outline" className="text-xs shrink-0">{trip.status}</Badge>
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                  )}
              </div>
            </TabsContent>

            {/* === NOTES TAB === */}
            <TabsContent value="notes" className="mt-4">
              {isVisible("notes") && (
              <div className="rounded-xl border bg-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                      <FileText className="w-3.5 h-3.5 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium">Notes</p>
                      <p className="text-xs text-muted-foreground">{notes.length} note{notes.length !== 1 ? "s" : ""}</p>
                    </div>
                  </div>
                  <Button size="sm" onClick={() => setShowAddNote(true)} variant="ghost" className="gap-1.5 text-xs">
                    <Plus className="w-3.5 h-3.5" /> Add Note
                  </Button>
                </div>

                {notes.length > 0 && (
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Search notes…" value={noteSearch} onChange={(e) => setNoteSearch(e.target.value)} className="pl-9 h-9" />
                  </div>
                )}

                {showAddNote && (
                  <div className="rounded-lg border border-border p-4 space-y-3 bg-muted/30">
                    <div className="flex gap-3">
                      <Select value={noteForm.comm_type} onValueChange={(v) => setNoteForm({ ...noteForm, comm_type: v })}>
                        <SelectTrigger className="w-[140px] h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {COMM_TYPES.map((t) => (<SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>))}
                        </SelectContent>
                      </Select>
                      <Input placeholder="Subject (optional)" value={noteForm.subject} onChange={(e) => setNoteForm({ ...noteForm, subject: e.target.value })} className="flex-1 h-9" />
                    </div>
                    <Textarea placeholder="Note details…" value={noteForm.content} onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })} rows={3} className="resize-none" />
                    <div className="flex gap-2 justify-end">
                      <Button variant="outline" size="sm" onClick={() => setShowAddNote(false)}>Cancel</Button>
                      <Button size="sm" onClick={addNote} disabled={postingNote || !noteForm.content.trim()} className="gap-1.5">
                        {postingNote ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Save Note
                      </Button>
                    </div>
                  </div>
                )}

                {(() => {
                  const q = noteSearch.toLowerCase().trim();
                  type TimelineItem = { type: "note"; data: ClientNote; timestamp: string } | { type: "email"; data: SyncedEmail; timestamp: string } | { type: "chat"; data: ChatMsg; timestamp: string };
                  const noteItems: TimelineItem[] = notes.filter(n => !q || n.content.toLowerCase().includes(q) || (n.subject && n.subject.toLowerCase().includes(q)) || n.comm_type.toLowerCase().includes(q)).map(n => ({ type: "note" as const, data: n, timestamp: n.created_at }));
                  const emailItems: TimelineItem[] = syncedEmails.filter(e => !q || (e.subject && e.subject.toLowerCase().includes(q)) || (e.body && e.body.toLowerCase().includes(q)) || e.sender.toLowerCase().includes(q) || e.recipient.toLowerCase().includes(q)).map(e => ({ type: "email" as const, data: e, timestamp: e.sent_at || e.received_at || e.created_at }));
                  const chatItems: TimelineItem[] = chatMessages.filter(m => !q || m.content.toLowerCase().includes(q)).map(m => ({ type: "chat" as const, data: m, timestamp: m.created_at }));
                  const timeline = [...noteItems, ...emailItems, ...chatItems].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
                  const visibleCount = notesExpanded ? timeline.length : 5;
                  const hiddenCount = Math.max(0, timeline.length - visibleCount);
                  const stripHtml = (html: string) => { const div = document.createElement("div"); div.innerHTML = html; return div.textContent || div.innerText || ""; };

                  if (timeline.length === 0) return <div className="rounded-lg border-2 border-dashed p-6 text-center"><p className="text-sm text-muted-foreground">No notes yet. Add one above!</p></div>;

                  return (
                    <div className="space-y-2">
                      {timeline.slice(0, visibleCount).map((item) => {
                        if (item.type === "note") {
                          const note = item.data;
                          const commType = COMM_TYPES.find(c => c.value === note.comm_type) || COMM_TYPES[COMM_TYPES.length - 1];
                          const IconComp = commType.icon;
                          return (
                            <div key={`note-${note.id}`} className="rounded-lg px-4 py-3 group hover:brightness-95 transition-all bg-muted/50 border-l-[3px]" style={{ borderLeftColor: `hsl(${commType.accent})` }}>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-3 min-w-0">
                                  <IconComp className={`w-4 h-4 mt-0.5 shrink-0 ${commType.textClass}`} />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className={`text-xs font-semibold tracking-wide uppercase ${commType.textClass}`}>{commType.label}</span>
                                      {note.subject && <span className="text-sm font-medium text-foreground">— {note.subject}</span>}
                                    </div>
                                    <p className="text-sm text-foreground mt-1 whitespace-pre-wrap break-words">{note.content}</p>
                                    <div className="flex items-center gap-2 mt-1.5">
                                      <p className="text-xs text-muted-foreground">
                                        {noteUserNames[note.user_id] || "You"} · {new Date(note.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                                      </p>
                                      {note.file_url && (
                                        <a href={note.file_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline flex items-center gap-1">
                                          <Paperclip className="w-3 h-3" /> {note.file_name || "Attachment"}
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <Button variant="ghost" size="sm" onClick={() => deleteNote(note.id)} className="opacity-0 group-hover:opacity-100 h-7 w-7 p-0 text-muted-foreground hover:text-destructive">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </div>
                            </div>
                          );
                        }
                        if (item.type === "chat") {
                          const msg = item.data as ChatMsg;
                          const isAdmin = msg.sender_role === "admin";
                          return (
                            <div key={`chat-${msg.id}`} className="rounded-lg px-4 py-3 bg-muted/50 border-l-[3px] border-accent">
                              <div className="flex items-start gap-3 min-w-0">
                                <MessageSquare className="w-4 h-4 mt-0.5 shrink-0 text-accent" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-semibold tracking-wide uppercase text-accent">{isAdmin ? "Admin Chat Reply" : "Web Chat"}</span>
                                  </div>
                                  <p className="text-sm text-foreground mt-1 whitespace-pre-wrap break-words">{msg.content}</p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {isAdmin ? "You" : client?.first_name || "Guest"} · {new Date(msg.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        }
                        if (item.type === "email") {
                        const e = item.data as SyncedEmail;
                        const isOutbound = e.direction === "outbound";
                        return (
                          <div key={`email-${e.id}`} className={`rounded-lg px-4 py-3 group hover:brightness-95 transition-all border-l-[3px] cursor-pointer ${isOutbound ? "bg-icon-lavender/15 border-icon-lavender" : "bg-blue-50 dark:bg-blue-950/30 border-blue-400"}`}
                            onClick={() => setPreviewEmail({ subject: e.subject || "(no subject)", body: e.body || "", from: e.sender, to: e.recipient, cc: undefined, date: new Date(item.timestamp).toLocaleString(), direction: e.direction })}>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-3 min-w-0">
                                {isOutbound ? <Send className="w-4 h-4 text-primary mt-0.5 shrink-0" /> : <Mail className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-xs font-semibold tracking-wide uppercase ${isOutbound ? "text-muted-foreground" : "text-blue-600 dark:text-blue-400"}`}>{isOutbound ? "Sent Email" : "Incoming Email"}</span>
                                    {e.subject && <span className="text-sm font-medium text-foreground">— {e.subject}</span>}
                                  </div>
                                  <p className="text-xs text-muted-foreground mt-0.5">{isOutbound ? `To: ${e.recipient}` : `From: ${e.sender}`}</p>
                                  <p className="text-sm text-foreground mt-1 line-clamp-1">{stripHtml(e.body || "")}</p>
                                  <p className="text-xs text-muted-foreground mt-1">{new Date(item.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</p>
                                </div>
                              </div>
                              {isOutbound && (
                                <TooltipProvider>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {e.opens_count > 0 ? (
                                      <Tooltip><TooltipTrigger><div className="flex items-center gap-0.5 text-emerald-600"><Eye className="w-3.5 h-3.5" /><span className="text-[10px] font-semibold">{e.opens_count}</span></div></TooltipTrigger><TooltipContent side="left" className="text-xs">Opened {e.opens_count} time{e.opens_count !== 1 ? "s" : ""}{e.last_opened_at && <span className="block text-muted-foreground">Last: {new Date(e.last_opened_at).toLocaleString()}</span>}</TooltipContent></Tooltip>
                                    ) : (
                                      <Tooltip><TooltipTrigger><Eye className="w-3.5 h-3.5 text-muted-foreground/40" /></TooltipTrigger><TooltipContent side="left" className="text-xs">Not opened yet</TooltipContent></Tooltip>
                                    )}
                                    {e.clicks_count > 0 && (
                                      <Tooltip><TooltipTrigger><div className="flex items-center gap-0.5 text-blue-600"><MousePointerClick className="w-3.5 h-3.5" /><span className="text-[10px] font-semibold">{e.clicks_count}</span></div></TooltipTrigger><TooltipContent side="left" className="text-xs">{e.clicks_count} link click{e.clicks_count !== 1 ? "s" : ""}{e.last_clicked_at && <span className="block text-muted-foreground">Last: {new Date(e.last_clicked_at).toLocaleString()}</span>}</TooltipContent></Tooltip>
                                    )}
                                  </div>
                                </TooltipProvider>
                              )}
                            </div>
                          </div>
                        );
                        }
                        return null;
                      })}
                      {!notesExpanded && hiddenCount > 0 && (
                        <button onClick={() => setNotesExpanded(true)} className="w-full text-center py-2 text-sm text-primary hover:text-primary/80 font-medium transition-colors">Show {hiddenCount} more {hiddenCount === 1 ? "entry" : "entries"}</button>
                      )}
                      {notesExpanded && timeline.length > 5 && (
                        <button onClick={() => setNotesExpanded(false)} className="w-full text-center py-2 text-sm text-muted-foreground hover:text-foreground font-medium transition-colors">Show less</button>
                      )}
                    </div>
                  );
                })()}
              </div>
              )}

              {previewEmail && (
                <AlertDialog open={!!previewEmail} onOpenChange={(open) => { if (!open) setPreviewEmail(null); }}>
                  <AlertContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                    <AlertDialogHeader>
                      <AlertTitle className="flex items-center gap-2 text-base">
                        {previewEmail.direction === "outbound" ? <Send className="h-4 w-4 text-primary" /> : <Mail className="h-4 w-4" />}
                        {previewEmail.subject}
                      </AlertTitle>
                      <AlertDialogDescription asChild>
                        <div className="space-y-3 text-sm">
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs border-b border-border pb-3">
                            {previewEmail.from && <span><strong className="text-foreground">From:</strong> {previewEmail.from}</span>}
                            {previewEmail.to && <span><strong className="text-foreground">To:</strong> {previewEmail.to}</span>}
                            {previewEmail.cc && <span><strong className="text-foreground">CC:</strong> {previewEmail.cc}</span>}
                            <span>{previewEmail.date}</span>
                          </div>
                          <div className="prose prose-sm max-w-none dark:prose-invert" dangerouslySetInnerHTML={{ __html: sanitizeHtml(previewEmail.body) || "<em>No content</em>" }} />
                        </div>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogAction onClick={() => setPreviewEmail(null)}>Close</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertContent>
                </AlertDialog>
              )}
            </TabsContent>

            {/* === FILES TAB === */}
            <TabsContent value="files" className="mt-4">
              <div className="rounded-xl border bg-card p-6">
                <ContactFilesStorage clientId={clientId!} contactName={`${client.first_name} ${client.last_name || ""}`.trim()} />
              </div>
            </TabsContent>
        </div>

        {/* Right Sidebar — Stats (sticky) */}
        <div className="w-64 shrink-0 hidden lg:block sticky top-0 self-start">
          <div className="space-y-3">

            <div className="rounded-xl border bg-card p-4 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contact Stats</p>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Total Events</span>
                <span className="text-xl font-bold">{trips.length}</span>
              </div>
              <div className="h-px bg-border" />
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Notes</span>
                  <span className="font-medium">{notes.length}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Portal Access</span>
                  <span className="font-medium">{(client as any).has_portal_access ? "Yes" : "No"}</span>
                </div>
                {client.email && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Email Status</span>
                    <Select
                      value={(client as any).email_status || "valid"}
                      onValueChange={async (val) => {
                        await supabase.from("clients").update({ email_status: val } as any).eq("id", clientId!);
                        fetchData();
                        toast.success("Email status updated");
                      }}
                    >
                      <SelectTrigger className="h-6 w-auto gap-1 border-0 bg-transparent px-1 text-sm font-medium shadow-none focus:ring-0">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="end">
                        <SelectItem value="valid">Valid</SelectItem>
                        <SelectItem value="active">Verified</SelectItem>
                        <SelectItem value="unverified">Unverified</SelectItem>
                        <SelectItem value="bounced">Bounced</SelectItem>
                        <SelectItem value="unsubscribed">Unsubscribed</SelectItem>
                        <SelectItem value="spam">Spam</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {hasStripeKey && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Card on File</span>
                    <span className="font-medium">{cardInfo?.has_card ? "Yes" : "No"}</span>
                  </div>
                )}
              </div>
            </div>

            {(client as any).source && (
              <div className="rounded-xl border bg-card p-4 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Lead Source</p>
                <Badge variant="secondary" className="text-xs">
                  {(client as any).source}
                </Badge>
              </div>
            )}

            <div className="rounded-xl border bg-card p-4 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Contact Type</p>
              <Badge variant="secondary" className="text-xs">
                {typeLabel}
              </Badge>
            </div>

            {/* Custom Fields moved to main column */}
          </div>
        </div>
      </div>
      </Tabs>

      {/* Compose Email/SMS Dialog */}
      {composeMode && (
        <Dialog open={!!composeMode} onOpenChange={(open) => !open && setComposeMode(null)}>
          <DialogContent className="sm:max-w-4xl">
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
                    <PopoverContent className="w-64 p-0" align="start" side="bottom" avoidCollisions={false} onWheel={(e) => e.stopPropagation()}>
                      <TemplatePickerList templates={msgTemplates} onSelect={applyTemplate} />
                    </PopoverContent>
                  )}
                </Popover>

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
                      tokens={EMAIL_TOKENS}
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

              {/* File attachment — email only */}
              {composeMode === "email" && (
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
              )}

              {/* Signature toggle — email only */}
              {composeMode === "email" && (
                <div className="shrink-0 space-y-2">
                  <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/30 px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PenLine className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-foreground">Include email signature</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {emailSignature.trim() ? (
                            <>Auto-built from your profile — <Link to="/admin/settings?section=profile" className="underline hover:text-foreground">edit in My Account</Link>.</>
                          ) : (
                            <>No signature yet — <Link to="/admin/settings?section=profile" className="underline hover:text-foreground">add one in My Account</Link>.</>
                          )}
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={includeSignature}
                      onCheckedChange={setIncludeSignature}
                      className="shrink-0"
                    />
                  </div>
                  {includeSignature && emailSignature.trim() && (
                    <div className="rounded-md border border-dashed border-border bg-background px-3 py-3">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2">Signature preview</p>
                      <div
                        className="text-foreground"
                        dangerouslySetInnerHTML={{ __html: emailSignature }}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Footer */}
              <div className="shrink-0 space-y-3 pt-2 border-t border-border">
                {composeMode === "email" && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/60 px-3 py-2.5">
                    <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      {hasConnectedInbox ? (
                        <>
                          <span className="font-medium text-foreground">Connected inbox:</span> This email will be sent directly via your linked account with open & click tracking. It will appear in this contact's timeline.
                        </>
                      ) : (
                        <>
                          <span className="font-medium text-foreground">Heads up:</span> This will open your default email client with the message pre-filled. A copy will also be saved as a note on this contact's timeline.
                          {composeFile && " You'll need to manually attach the file in your email client."}
                        </>
                      )}
                    </div>
                  </div>
                )}
                {composeMode === "sms" && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/60 px-3 py-2.5">
                    <MessageSquare className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <div className="text-xs text-muted-foreground leading-relaxed">
                      {addons.communication_hub ? (
                        <>
                          <span className="font-medium text-foreground">Direct message:</span> This message will be sent directly via your connected Twilio number. It will appear in this contact's timeline.
                        </>
                      ) : (
                        <>
                          <span className="font-medium text-foreground">Heads up:</span> This will open your default messaging app with the message pre-filled. A copy will also be saved as a note.
                        </>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex gap-3 justify-end items-center">
                  {composeMode === "email" && (
                    <button
                      onClick={() => setShowAiWriter(true)}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-gradient-to-r from-purple-600/10 to-blue-600/10 text-purple-600 hover:from-purple-600/20 hover:to-blue-600/20 border border-purple-300/40 transition-all mr-auto"
                      title="AI Email Writer (1 Quo)"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      AI Write
                    </button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => setComposeMode(null)}>Cancel</Button>
                  <Button
                    size="sm"
                    onClick={handleComposeSendClick}
                    disabled={composeSending || (!composeBody.trim() && !composeFile)}
                    className="gap-1.5"
                  >
                    {composeSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    {hasConnectedInbox && composeMode === "email" ? "Send Email" : composeMode === "sms" && addons.communication_hub ? "Send Message" : `Open in ${composeMode === "email" ? "Email" : "Messages"} & Log Note`}
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* AI Email Writer Dialog */}
      {client && (
        <AiEmailWriterDialog
          open={showAiWriter}
          onOpenChange={setShowAiWriter}
          clientId={clientId!}
          onGenerated={(aiSubject, aiBody) => {
            setComposeSubject(aiSubject);
            setComposeBody(aiBody);
          }}
        />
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

      <AddTripDialog open={showAddTrip} onOpenChange={setShowAddTrip} clientId={clientId!} onCreated={fetchData} />

      {/* Edit Client Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif">Edit Contact</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 pb-20">
            {/* Lead Type buttons */}
            <div className="flex flex-wrap gap-1.5">
              {clientTypes.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setEditForm({ ...editForm, client_type: t.value })}
                  className="px-3 py-1.5 text-xs font-medium rounded-full border transition-all"
                  style={editForm.client_type === t.value
                    ? { backgroundColor: t.color + "20", borderColor: t.color, color: t.color }
                    : { borderColor: "hsl(var(--border))", color: "hsl(var(--muted-foreground))" }
                  }
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="First name" required value={editForm.first_name} onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })} />
              <Input placeholder="Last name (optional)" value={editForm.last_name} onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })} />
            </div>
            <Input type="email" placeholder="Email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} />
            <Input placeholder="Phone" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            <Input placeholder="Company" value={editForm.company_name} onChange={(e) => setEditForm({ ...editForm, company_name: e.target.value })} />
            <Input placeholder="Location" value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} />
            <Textarea placeholder="Address" value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} rows={2} />
            <Select value={editForm.owner_user_id || "unassigned"} onValueChange={(v) => setEditForm({ ...editForm, owner_user_id: v === "unassigned" ? "" : v })}>
              <SelectTrigger>
                <SelectValue placeholder="Assign owner" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">No Owner</SelectItem>
                {orgMembers.map((m) => (
                  <SelectItem key={m.user_id} value={m.user_id}>{m.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder="Source (e.g. Referral, Google, Instagram)" value={editForm.source} onChange={(e) => setEditForm({ ...editForm, source: e.target.value })} />
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Social Handles</p>
              <div className="grid grid-cols-1 gap-2">
                <div className="relative">
                  <Instagram className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Instagram handle" value={editForm.instagram} onChange={(e) => setEditForm({ ...editForm, instagram: e.target.value })} className="pl-9" />
                </div>
                <div className="relative">
                  <Facebook className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Facebook username" value={editForm.facebook} onChange={(e) => setEditForm({ ...editForm, facebook: e.target.value })} className="pl-9" />
                </div>
                <div className="relative">
                  <XIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="X handle" value={editForm.x_handle} onChange={(e) => setEditForm({ ...editForm, x_handle: e.target.value })} className="pl-9" />
                </div>
                <div className="relative">
                  <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="LinkedIn username" value={editForm.linkedin} onChange={(e) => setEditForm({ ...editForm, linkedin: e.target.value })} className="pl-9" />
                </div>
                <div className="relative">
                  <TikTokIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="TikTok username" value={editForm.tiktok} onChange={(e) => setEditForm({ ...editForm, tiktok: e.target.value })} className="pl-9" />
                </div>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="Website URL" value={editForm.website} onChange={(e) => setEditForm({ ...editForm, website: e.target.value })} className="pl-9" />
                </div>
              </div>
            </div>
            <Textarea placeholder="Notes" value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} rows={3} />
            <div className="sticky bottom-0 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 px-4 sm:px-6 py-3 bg-background/95 backdrop-blur-sm border-t border-border">
              <Button type="submit" disabled={saving} className="w-full">
                {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Save Changes
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Social DM Dialog */}
      {socialDm && client && user && (
        <SocialDmDialog
          open={!!socialDm}
          onOpenChange={(open) => { if (!open) setSocialDm(null); }}
          platform={socialDm.platform}
          handle={socialDm.handle}
          clientId={clientId!}
          clientName={`${client.first_name} ${client.last_name}`}
          userId={user.id}
          onNoteSaved={fetchData}
        />
      )}

      {/* AI Social Lookup Dialog */}
      {client && (
        <AiSocialLookupDialog
          open={showAiSocialLookup}
          onOpenChange={setShowAiSocialLookup}
          clientId={clientId!}
          clientName={`${client.first_name} ${client.last_name || ""}`.trim()}
          onComplete={fetchData}
        />
      )}

      {/* AI Sales Coach Dialog */}
      {client && (
        <AiSalesCoachDialog
          open={showAiSalesCoach}
          onOpenChange={setShowAiSalesCoach}
          clientId={clientId!}
          clientName={`${client.first_name} ${client.last_name || ""}`.trim()}
        />
      )}
      <DeletingContactOverlay
        open={!!deleteProgress}
        current={deleteProgress?.current ?? 0}
        total={deleteProgress?.total ?? 0}
        label={deleteProgress?.label}
      />
    </>
  );
};

export default AdminClientDetail;
