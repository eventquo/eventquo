import { useEffect, useState, useCallback } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import VendorRoomsSection from "@/components/admin/VendorRoomsSection";
import VendorRatingStars from "@/components/admin/VendorRatingStars";
import VendorLinkedContacts from "@/components/admin/VendorLinkedContacts";
import VendorUnifiedTimeline from "@/components/admin/VendorUnifiedTimeline";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import { useOrgId } from "@/hooks/useOrgId";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { formatPhone } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { ArrowLeft, Pencil, Trash2, Star, MessageSquare, Globe, Phone, Mail, MapPin, Clock, HandHeart, ShieldCheck, Plus, Send, Loader2, Eye, FileText, Paperclip, X, Braces, Save } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import TagPicker from "@/components/admin/TagPicker";
import { useCardPreferences } from "@/hooks/useCardPreferences";
import CardVisibilityToggle from "@/components/admin/CardVisibilityToggle";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import CustomFieldsCard from "@/components/admin/CustomFieldsCard";
import AiVendorLookupDialog from "@/components/admin/AiVendorLookupDialog";
import { Sparkles, Zap } from "lucide-react";

const VENDOR_CARDS = [
  { key: "vendor_header", label: "Vendor Header" },
  { key: "portal_access", label: "Portal Access" },
  { key: "linked_contacts", label: "Linked Contacts" },
  { key: "contact", label: "Contact" },
  { key: "details", label: "Details" },
  { key: "client_ratings", label: "Client Ratings" },
  { key: "venue_rooms", label: "Venue Rooms" },
  { key: "unified_timeline", label: "Unified Timeline" },
  { key: "communications", label: "Communications" },
];

interface Vendor {
  id: string;
  name: string;
  category: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  notes: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  hours: string | null;
  google_rating: number | null;
  vendor_type: string;
  instagram: string | null;
  facebook: string | null;
  x_handle: string | null;
  linkedin: string | null;
  tiktok: string | null;
}

interface VendorComm {
  id: string;
  comm_date: string;
  comm_type: string;
  subject: string | null;
  notes: string | null;
}

const AdminVendorDetail = () => {
  const { vendorId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addons } = useOrgAddons();
  const { orgId } = useOrgId();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [showEdit, setShowEdit] = useState(false);
  const [form, setForm] = useState({ name: "", category: "", phone: "", email: "", website: "", notes: "", address: "", latitude: "", longitude: "", hours: "", google_rating: "", vendor_type: "service", instagram: "", facebook: "", x_handle: "", linkedin: "", tiktok: "" });
  const [saving, setSaving] = useState(false);
  const [showAiLookup, setShowAiLookup] = useState(false);
  const [vendorCategories, setVendorCategories] = useState<{id: string; name: string; icon: string; color: string}[]>([]);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [avgRating, setAvgRating] = useState<{ avg: number; count: number } | null>(null);

  // Communications
  const [comms, setComms] = useState<VendorComm[]>([]);
  const [showAddComm, setShowAddComm] = useState(false);
  const [commForm, setCommForm] = useState({ comm_type: "email", subject: "", notes: "" });

  // Compose dialog state
  const [composeMode, setComposeMode] = useState<"email" | "sms" | null>(null);
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeSending, setComposeSending] = useState(false);
  const [composeFile, setComposeFile] = useState<File | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Message templates
  interface MsgTemplate { id: string; name: string; subject: string | null; body: string; }
  const [msgTemplates, setMsgTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);

  // Linked contacts for unified timeline
  const [linkedContactIds, setLinkedContactIds] = useState<string[]>([]);
  const [linkedContactNameMap, setLinkedContactNameMap] = useState<Record<string, string>>({});

  const handleContactsChange = useCallback((contacts: any[]) => {
    setLinkedContactIds(contacts.map(c => c.client_id));
    const nameMap: Record<string, string> = {};
    contacts.forEach(c => { nameMap[c.client_id] = `${c.first_name} ${c.last_name || ""}`.trim(); });
    setLinkedContactNameMap(nameMap);
  }, []);

  const { hiddenCards, toggleCard, isVisible } = useCardPreferences("vendor_detail", VENDOR_CARDS);

  const fetchVendor = async () => {
    if (!vendorId) return;
    const { data } = await supabase.from("vendors").select("*").eq("id", vendorId).maybeSingle();
    if (data) setVendor(data as unknown as Vendor);
  };

  const fetchComms = async () => {
    if (!vendorId) return;
    const { data } = await supabase.from("vendor_communications").select("id, comm_date, comm_type, subject, notes").eq("vendor_id", vendorId).order("comm_date", { ascending: false });
    setComms((data as VendorComm[]) || []);
  };

  const fetchCategories = async () => {
    if (!orgId) return;
    const { data } = await supabase.from("vendor_categories").select("id, name, icon, color").eq("org_id", orgId).order("sort_order");
    setVendorCategories((data as any[]) || []);
  };

  const fetchRatings = async () => {
    if (!vendorId) return;
    const { data } = await (supabase
      .from("vendor_ratings" as any)
      .select("rating")
      .eq("vendor_id", vendorId) as any);
    const ratings = (data as any[]) || [];
    if (ratings.length > 0) {
      const sum = ratings.reduce((a: number, r: any) => a + r.rating, 0);
      setAvgRating({ avg: sum / ratings.length, count: ratings.length });
    }
  };

  useEffect(() => { fetchVendor(); fetchComms(); fetchCategories(); fetchRatings(); }, [vendorId]);

  const openEdit = () => {
    if (!vendor) return;
    setForm({
      name: vendor.name,
      category: vendor.category || "",
      phone: vendor.phone || "",
      email: vendor.email || "",
      website: vendor.website || "",
      notes: vendor.notes || "",
      address: vendor.address || "",
      latitude: vendor.latitude != null ? String(vendor.latitude) : "",
      longitude: vendor.longitude != null ? String(vendor.longitude) : "",
      hours: vendor.hours || "",
      google_rating: vendor.google_rating != null ? String(vendor.google_rating) : "",
      vendor_type: vendor.vendor_type || "service",
      instagram: vendor.instagram || "",
      facebook: vendor.facebook || "",
      x_handle: vendor.x_handle || "",
      linkedin: vendor.linkedin || "",
      tiktok: vendor.tiktok || "",
    });
    setShowEdit(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId) return;
    setSaving(true);
    await supabase.from("vendors").update({
      name: form.name.trim(),
      category: form.category.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      website: form.website.trim() || null,
      notes: form.notes.trim() || null,
      address: form.address.trim() || null,
      latitude: form.latitude ? parseFloat(form.latitude) : null,
      longitude: form.longitude ? parseFloat(form.longitude) : null,
      hours: form.hours.trim() || null,
      google_rating: form.google_rating ? parseFloat(form.google_rating) : null,
      vendor_type: form.vendor_type,
      instagram: form.instagram.trim() || null,
      facebook: form.facebook.trim() || null,
      x_handle: form.x_handle.trim() || null,
      linkedin: form.linkedin.trim() || null,
      tiktok: form.tiktok.trim() || null,
    } as any).eq("id", vendorId);
    setSaving(false);
    setShowEdit(false);
    fetchVendor();
    toast.success("Vendor updated");
  };

  const addComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId || !user) return;
    await supabase.from("vendor_communications").insert({
      vendor_id: vendorId,
      comm_type: commForm.comm_type as any,
      subject: commForm.subject.trim() || null,
      notes: commForm.notes.trim() || null,
      user_id: user.id,
    });
    setShowAddComm(false);
    setCommForm({ comm_type: "email", subject: "", notes: "" });
    fetchComms();
    toast.success("Communication logged");
  };

  const deleteComm = async (id: string) => {
    await supabase.from("vendor_communications").delete().eq("id", id);
    fetchComms();
  };

  const openCompose = async (mode: "email" | "sms") => {
    setComposeMode(mode);
    setComposeSubject("");
    setComposeBody("");
    setComposeFile(null);
    setShowTemplates(false);
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body").eq("channel", mode).order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) { toast.error("File must be under 10MB"); return; }
      setComposeFile(file);
    }
  };

  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const handleComposeSend = async () => {
    if (!vendor || !user || !vendorId) return;
    setComposeSending(true);

    // Upload file if present
    let fileUrl: string | null = null;
    let fileName: string | null = null;
    if (composeFile) {
      setUploadingFile(true);
      const ext = composeFile.name.split(".").pop();
      const path = `vendor-${vendorId}/${Date.now()}.${ext}`;
      const { error: uploadErr } = await supabase.storage.from("comm-attachments").upload(path, composeFile);
      if (uploadErr) { toast.error("File upload failed"); setUploadingFile(false); setComposeSending(false); return; }
      const { data: urlData } = supabase.storage.from("comm-attachments").getPublicUrl(path);
      fileUrl = urlData.publicUrl;
      fileName = composeFile.name;
      setUploadingFile(false);
    }

    const plainBody = htmlToPlain(composeBody);

    if (composeMode === "email") {
      // Collect all emails: vendor email + linked contact emails
      const allEmails: string[] = [];
      if (vendor.email) allEmails.push(vendor.email);
      linkedContactIds.forEach(cid => {
        // We'll need to look up emails from the linked contacts
      });
      // Fetch linked contact emails
      if (linkedContactIds.length > 0) {
        const { data: contactEmails } = await supabase
          .from("clients")
          .select("email")
          .in("id", linkedContactIds);
        (contactEmails || []).forEach((c: any) => {
          if (c.email && !allEmails.includes(c.email)) allEmails.push(c.email);
        });
      }

      if (allEmails.length === 0) {
        toast.error("No email addresses available");
        setComposeSending(false);
        return;
      }

      const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
      await copyAndOpenMailto({ to: allEmails.join(","), subject: composeSubject, htmlBody: composeBody });
      toast.success(allEmails.length > 1
        ? `Email opened for ${allEmails.length} recipients — paste formatted content`
        : "Formatted email copied — paste into your email body"
      );
    } else if (composeMode === "sms" && vendor.phone) {
      if (addons.communication_hub) {
        try {
          const { data, error } = await supabase.functions.invoke("send-sms", {
            body: { to: vendor.phone, body: plainBody },
          });
          if (error) throw error;
          if (data?.error) throw new Error(data.error);
          toast.success("SMS sent via Twilio!");
        } catch (e: any) {
          toast.error(e.message || "Failed to send SMS");
          setComposeSending(false);
          return;
        }
      } else {
        const smsBody = plainBody ? `?body=${encodeURIComponent(plainBody)}` : "";
        window.open(`sms:${vendor.phone}${smsBody}`, "_blank");
      }
    }

    // Log as vendor communication
    const noteContent = composeMode === "email"
      ? `${composeSubject ? `Subject: ${composeSubject}\n\n` : ""}${composeBody}`
      : composeBody;

    if (noteContent.trim() || fileUrl) {
      await supabase.from("vendor_communications").insert({
        vendor_id: vendorId,
        user_id: user.id,
        comm_type: (composeMode === "email" ? "email" : "text") as any,
        subject: composeMode === "email" ? (composeSubject.trim() || null) : null,
        notes: (plainBody || (fileName ? `Attached: ${fileName}` : "")).trim() || null,
      });
      fetchComms();
    }

    setComposeSending(false);
    setComposeMode(null);
    toast.success(`${composeMode === "email" ? "Email" : "SMS"} opened & logged`);
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setComposeBody(tpl.body);
    if (tpl.subject) setComposeSubject(tpl.subject);
    setShowTemplates(false);
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTemplateName.trim() || !composeBody.trim()) return;
    setSavingTemplate(true);
    const { error } = await (supabase.from("message_templates" as any) as any).insert({
      name: saveTemplateName.trim(),
      subject: composeSubject.trim() || null,
      body: composeBody,
      channel: composeMode === "email" ? "email" : "sms",
    });
    setSavingTemplate(false);
    if (error) { toast.error("Failed to save template"); return; }
    toast.success("Saved as template");
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body").eq("channel", composeMode).order("name") as any);
    setMsgTemplates((data as MsgTemplate[]) || []);
  };

  if (!vendor) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );

  return (
    <>
      <AdminPageHeader
        title={vendor.name || "Vendor"}
        backTo="/admin/vendors"
        backLabel="Vendors"
      >
        <CardVisibilityToggle cards={VENDOR_CARDS} hiddenCards={hiddenCards} onToggle={toggleCard} />
      </AdminPageHeader>
      <div className="flex gap-6 items-start">
        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-4 sm:space-y-6">

          {/* Vendor Identity Card */}
          {isVisible("vendor_header") && (
          <div className="rounded-xl border bg-card p-4 sm:p-6 space-y-4 sm:space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    {vendor.vendor_type === "location" ? (
                      <MapPin className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                    ) : (
                      <HandHeart className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-semibold text-foreground truncate">{vendor.name}</h1>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <Badge variant={vendor.vendor_type === "location" ? "default" : "secondary"} className="text-xs gap-1">
                        {vendor.vendor_type === "location" ? <><MapPin className="w-3 h-3" /> Location</> : <><HandHeart className="w-3 h-3" /> Service</>}
                      </Badge>
                      {vendor.category && (
                        <Badge variant="outline" className="text-xs">
                          {vendor.category}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {(vendor as any).google_rating && (
                  <div className="flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                    <span className="text-sm font-medium text-foreground">{(vendor as any).google_rating} / 5</span>
                    <span className="text-xs text-muted-foreground">Google Reviews</span>
                  </div>
                )}

                <div className="pt-1">
                  <TagPicker entityType="vendor" entityId={vendorId!} />
                </div>
              </div>
            </div>

            {/* Action Buttons Row */}
            <div className="flex items-center gap-1.5 sm:gap-2 pt-3 border-t border-border flex-wrap">
              {vendor.email && (
                <Button variant="outline" size="sm" onClick={() => openCompose("email")} className="gap-1 sm:gap-1.5 text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                  <Mail className="w-3.5 h-3.5" /> Email
                </Button>
              )}
              {vendor.phone && (
                <>
                  <Button variant="outline" size="sm" onClick={() => openCompose("sms")} className="gap-1 sm:gap-1.5 text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                    <MessageSquare className="w-3.5 h-3.5" /> Text
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => window.open(`tel:${vendor.phone}`, "_blank")} className="gap-1 sm:gap-1.5 text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                    <Phone className="w-3.5 h-3.5" /> Call
                  </Button>
                </>
              )}
              {vendor.website && (
                <Button variant="outline" size="sm" onClick={() => window.open(vendor.website!, "_blank")} className="gap-1 sm:gap-1.5 text-xs sm:text-sm h-8 sm:h-9 px-2 sm:px-3">
                  <Globe className="w-3.5 h-3.5" /> Website
                </Button>
              )}
              <div className="flex-1 min-w-1" />
              <button
                onClick={() => setShowAiLookup(true)}
                className="inline-flex items-center gap-1 sm:gap-1.5 text-xs font-medium px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-700 hover:to-blue-700 transition-colors shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">AI Lookup</span>
                <span className="inline-flex items-center gap-0.5 px-1 sm:px-1.5 py-0.5 rounded bg-white/20 text-[10px] font-bold">
                  <Zap className="w-2.5 h-2.5" />1
                </span>
              </button>
              <Button variant="ghost" size="sm" onClick={openEdit} className="gap-1 sm:gap-1.5 h-8 sm:h-9 px-2 sm:px-3">
                <Pencil className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Edit</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  if (!window.confirm("Delete this vendor?")) return;
                  await supabase.from("vendors").delete().eq("id", vendorId!);
                  toast.success("Vendor deleted");
                  navigate("/admin/vendors");
                }}
                className="gap-1 h-8 sm:h-9 px-2 sm:px-3 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
          )}

          {/* Portal Access */}
          {isVisible("portal_access") && (
          <div className="rounded-xl border bg-card p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm font-medium">Vendor Portal Access</p>
                  <p className="text-xs text-muted-foreground">Allow this vendor to log in and view assigned events.</p>
                </div>
              </div>
              <Switch
                checked={(vendor as any).has_portal_access ?? false}
                onCheckedChange={async (checked) => {
                  const { error } = await supabase
                    .from("vendors")
                    .update({ has_portal_access: checked } as any)
                    .eq("id", vendorId!);
                  if (error) {
                    toast.error("Failed to update portal access");
                  } else {
                    toast.success(checked ? "Portal access granted" : "Portal access revoked");
                    fetchVendor();
                  }
                }}
              />
            </div>
            {(vendor as any).has_portal_access && (
              <div className="pt-3 border-t border-border">
                <Link
                  to={`/vendor-portal?preview=true&vendorId=${vendorId}`}
                  className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview Portal as this Vendor
                </Link>
              </div>
            )}
          </div>
          )}

          {/* Linked Contacts */}
          {isVisible("linked_contacts") && (
            <VendorLinkedContacts
              vendorId={vendorId!}
              vendorName={vendor.name}
              onContactsChange={handleContactsChange}
            />
          )}

          {/* Contact */}
          {isVisible("contact") && (
          <div className="rounded-xl border bg-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                <Phone className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <p className="text-sm font-medium">Contact</p>
            </div>
            <div className="space-y-3 text-sm">
              {vendor.phone && (
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="text-foreground">{formatPhone(vendor.phone)}</span>
                </div>
              )}
              {vendor.email && (
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                  <a href={`mailto:${vendor.email}`} className="text-foreground hover:text-primary transition-colors">{vendor.email}</a>
                </div>
              )}
              {vendor.website && (
                <div className="flex items-center gap-3">
                  <Globe className="w-4 h-4 text-muted-foreground shrink-0" />
                  <a href={vendor.website} target="_blank" rel="noopener noreferrer" className="text-foreground hover:text-primary transition-colors truncate">{vendor.website}</a>
                </div>
              )}
              {!vendor.phone && !vendor.email && !vendor.website && (
                <p className="text-muted-foreground">No contact info.</p>
              )}
            </div>
            {(vendor.email || vendor.phone) && (
              <div className="flex items-center gap-2 pt-3 border-t border-border">
                {vendor.email && (
                  <Button variant="outline" size="sm" onClick={() => openCompose("email")} className="gap-1.5">
                    <Mail className="w-3.5 h-3.5" /> Email
                  </Button>
                )}
                {vendor.phone && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => openCompose("sms")} className="gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" /> Text
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => window.open(`tel:${vendor.phone}`, "_blank")} className="gap-1.5">
                      <Phone className="w-3.5 h-3.5" /> Call
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
          )}

          {/* Details */}
          {isVisible("details") && (
          <div className="rounded-xl border bg-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center">
                <MapPin className="w-3.5 h-3.5 text-orange-600" />
              </div>
              <p className="text-sm font-medium">Details</p>
            </div>
            <div className="space-y-3 text-sm">
              {(vendor as any).address && (
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  <span className="text-foreground">{(vendor as any).address}</span>
                </div>
              )}
              {(vendor as any).hours && (
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  <span className="text-foreground">{(vendor as any).hours}</span>
                </div>
              )}
              {vendor.notes && (
                <p className="text-sm text-muted-foreground italic border-l-2 border-border pl-3 mt-2">{vendor.notes}</p>
              )}
              {!(vendor as any).address && !(vendor as any).hours && !vendor.notes && (
                <p className="text-muted-foreground">No details.</p>
              )}
            </div>
          </div>
          )}

          {/* Client Ratings */}
          {isVisible("client_ratings") && avgRating && (
          <div className="rounded-xl border bg-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-yellow-500/10 flex items-center justify-center">
                <Star className="w-3.5 h-3.5 text-yellow-600 fill-yellow-600" />
              </div>
              <div>
                <p className="text-sm font-medium">Client Ratings</p>
                <p className="text-xs text-muted-foreground">{avgRating.count} rating{avgRating.count !== 1 ? "s" : ""}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <VendorRatingStars rating={Math.round(avgRating.avg)} readonly size="md" />
              <span className="text-lg font-bold text-foreground">{avgRating.avg.toFixed(1)}</span>
              <span className="text-xs text-muted-foreground">/ 5</span>
            </div>
          </div>
          )}

          {/* Venue Rooms (only for location vendors with seating addon) */}
          {isVisible("venue_rooms") && vendor.vendor_type === "location" && addons.event_seating && (
            <VendorRoomsSection vendorId={vendorId!} />
          )}

          {/* Custom Fields */}
          <CustomFieldsCard entityType="vendor" entityId={vendorId} entityClassification={vendor?.category || undefined} />

          {/* Unified Timeline */}
          {isVisible("unified_timeline") && (
            <VendorUnifiedTimeline
              contactIds={linkedContactIds}
              contactNameMap={linkedContactNameMap}
            />
          )}

          {/* Communications */}
          {isVisible("communications") && (
          <div className="rounded-xl border bg-card p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
                  <MessageSquare className="w-3.5 h-3.5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm font-medium">Communications</p>
                  <p className="text-xs text-muted-foreground">{comms.length} logged</p>
                </div>
              </div>
              <Button size="sm" onClick={() => setShowAddComm(true)} variant="outline" className="gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Log Communication
              </Button>
            </div>
            {comms.length === 0 ? (
              <div className="rounded-lg border-2 border-dashed p-8 text-center">
                <p className="text-sm text-muted-foreground">No communications logged.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {comms.map((c) => (
                  <div key={c.id} className="rounded-lg bg-muted/50 px-4 py-3 group hover:bg-muted transition-colors">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                          <span className="font-semibold uppercase tracking-widest">{c.comm_type}</span>
                          <span>{new Date(c.comm_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
                        </div>
                        {c.subject && <p className="font-medium text-sm text-foreground">{c.subject}</p>}
                        {c.notes && <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">{c.notes}</p>}
                      </div>
                      <button onClick={() => deleteComm(c.id)} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
        </div>

        {/* Right Sidebar — Stats (sticky) */}
        <div className="w-64 shrink-0 hidden lg:block sticky top-0 self-start">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">Vendor Stats</p>

            <div className="rounded-xl border bg-card p-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">Communications</span>
                <span className="text-xl font-bold">{comms.length}</span>
              </div>
              <div className="h-px bg-border" />
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Portal Access</span>
                  <span className="font-medium">{(vendor as any).has_portal_access ? "Yes" : "No"}</span>
                </div>
                {(vendor as any).google_rating && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Google Rating</span>
                    <span className="font-medium flex items-center gap-1">
                      <Star className="w-3 h-3 text-yellow-500 fill-yellow-500" />
                      {(vendor as any).google_rating}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border bg-card p-4 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Type</p>
              <Badge variant={vendor.vendor_type === "location" ? "default" : "secondary"} className="text-xs gap-1">
                {vendor.vendor_type === "location" ? <><MapPin className="w-3 h-3" /> Location</> : <><HandHeart className="w-3 h-3" /> Service</>}
              </Badge>
            </div>

            {vendor.category && (
              <div className="rounded-xl border bg-card p-4 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">Category</p>
                <Badge variant="outline" className="text-xs">
                  {vendor.category}
                </Badge>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Vendor Dialog */}
      <Dialog open={showEdit} onOpenChange={setShowEdit}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-serif">Edit Vendor</DialogTitle></DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <Input placeholder="Name *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Latitude" type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
              <Input placeholder="Longitude" type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            </div>
            {vendorCategories.length > 0 && !creatingCategory ? (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Category</label>
                <Select value={form.category} onValueChange={(v) => {
                  if (v === "__new__") {
                    setCreatingCategory(true);
                    setNewCategoryName("");
                  } else {
                    setForm({ ...form, category: v });
                  }
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {vendorCategories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                    ))}
                    <SelectItem value="__new__">
                      <span className="flex items-center gap-1.5 text-primary"><Plus className="w-3.5 h-3.5" /> Create New</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : creatingCategory ? (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">New Category</label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Category name"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    autoFocus
                  />
                  <Button type="button" size="sm" disabled={!newCategoryName.trim()} onClick={async () => {
                    if (!orgId || !newCategoryName.trim()) return;
                    const { data, error } = await supabase.from("vendor_categories").insert({
                      name: newCategoryName.trim(),
                      org_id: orgId,
                      icon: "Tag",
                      color: "#6b7280",
                      sort_order: vendorCategories.length,
                    } as any).select("id, name, icon, color").single();
                    if (error) { toast.error("Failed to create category"); return; }
                    if (data) {
                      setVendorCategories([...vendorCategories, data as any]);
                      setForm({ ...form, category: (data as any).name });
                    }
                    setCreatingCategory(false);
                    setNewCategoryName("");
                  }}>
                    <Save className="w-3.5 h-3.5" />
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setCreatingCategory(false)}>
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <Input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            )}
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Vendor Type</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm({ ...form, vendor_type: "service" })} className={`flex-1 px-3 py-2 text-sm rounded-md border transition-colors ${form.vendor_type === "service" ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-border"}`}>
                  <HandHeart className="w-3.5 h-3.5 inline mr-1.5" />Service
                </button>
                <button type="button" onClick={() => setForm({ ...form, vendor_type: "location" })} className={`flex-1 px-3 py-2 text-sm rounded-md border transition-colors ${form.vendor_type === "location" ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-border"}`}>
                  <MapPin className="w-3.5 h-3.5 inline mr-1.5" />Location
                </button>
              </div>
            </div>
            <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <Input placeholder="Hours (e.g. Mon-Fri 9am-5pm)" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
            <Input placeholder="Google Reviews Rating (e.g. 4.5)" type="number" step="0.1" min="0" max="5" value={form.google_rating} onChange={(e) => setForm({ ...form, google_rating: e.target.value })} />
            <div className="pt-2 border-t border-border">
              <label className="text-xs text-muted-foreground mb-1.5 block font-semibold tracking-wider uppercase">Social Handles</label>
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Instagram" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} />
                <Input placeholder="Facebook" value={form.facebook} onChange={(e) => setForm({ ...form, facebook: e.target.value })} />
                <Input placeholder="X (Twitter)" value={form.x_handle} onChange={(e) => setForm({ ...form, x_handle: e.target.value })} />
                <Input placeholder="LinkedIn" value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} />
                <Input placeholder="TikTok" value={form.tiktok} onChange={(e) => setForm({ ...form, tiktok: e.target.value })} />
              </div>
            </div>
            <Input placeholder="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <Button type="submit" disabled={saving} className="w-full">{saving ? "Saving…" : "Save Changes"}</Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Communication Dialog */}
      <Dialog open={showAddComm} onOpenChange={setShowAddComm}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-serif">Log Communication</DialogTitle></DialogHeader>
          <form onSubmit={addComm} className="space-y-3">
            <select value={commForm.comm_type} onChange={(e) => setCommForm({ ...commForm, comm_type: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background">
              <option value="email">Email</option>
              <option value="call">Call</option>
              <option value="text">Text</option>
              <option value="other">Other</option>
            </select>
            <Input placeholder="Subject" value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} />
            <textarea placeholder="Notes" value={commForm.notes} onChange={(e) => setCommForm({ ...commForm, notes: e.target.value })} className="w-full px-3 py-2 border border-input rounded-md text-sm bg-background min-h-[100px]" />
            <Button type="submit" className="w-full">Log Communication</Button>
          </form>
        </DialogContent>
      </Dialog>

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
              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-muted/50 border border-border shrink-0">
                <Mail className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                <div className="text-sm text-muted-foreground flex-1">
                  <span>To: </span>
                  {composeMode === "email" ? (
                    <span className="font-medium text-foreground">
                      {vendor.email || ""}
                      {linkedContactIds.length > 0 && (
                        <span className="text-xs text-muted-foreground ml-1">
                          + {linkedContactIds.length} linked contact{linkedContactIds.length !== 1 ? "s" : ""}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="font-medium text-foreground">{formatPhone(vendor.phone)}</span>
                  )}
                </div>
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

              {/* Template toolbar */}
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
                  {composeMode === "sms" && addons.communication_hub ? (
                    <>
                      <MessageSquare className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <div className="text-xs text-muted-foreground leading-relaxed">
                        <span className="font-medium text-foreground">Direct SMS:</span> This message will be sent directly via your connected Twilio number. It will appear in the vendor's communication log.
                      </div>
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <div className="text-xs text-muted-foreground leading-relaxed">
                        <span className="font-medium text-foreground">Heads up:</span> This will open your default {composeMode === "email" ? "email client" : "messaging app"} with the message pre-filled. A copy will also be saved to the vendor's communication log.
                      </div>
                    </>
                  )}
                </div>
                <div className="flex gap-3 justify-end">
                  <Button variant="outline" size="sm" onClick={() => setComposeMode(null)}>Cancel</Button>
                  <Button
                    size="sm"
                    onClick={handleComposeSend}
                    disabled={composeSending || !composeBody.trim()}
                    className="gap-1.5"
                  >
                    {composeSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    {composeMode === "sms" && addons.communication_hub ? "Send SMS" : `Open in ${composeMode === "email" ? "Email" : "Messages"} & Log`}
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {vendor && (
        <AiVendorLookupDialog
          open={showAiLookup}
          onOpenChange={setShowAiLookup}
          vendorId={vendor.id}
          vendorName={vendor.name}
          hasAddress={!!vendor.address}
          onComplete={() => fetchVendor()}
        />
      )}
    </>
  );
};

export default AdminVendorDetail;
