import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import GravatarAvatar from "@/components/admin/GravatarAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent as AlertContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle as AlertTitle } from "@/components/ui/alert-dialog";
import { ArrowLeft, Building2, Pencil, Loader2, Save, Trash2, Plus, Phone, Mail, Globe, MapPin, UserPlus, X, Calendar, MessageSquare, FileText } from "lucide-react";
import { toast } from "sonner";
import { formatPhone } from "@/lib/utils";

interface Company {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  industry: string | null;
  notes: string | null;
  created_at: string;
}

interface LinkedContact {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  client_type: string;
}

interface CommNote {
  id: string;
  content: string;
  created_at: string;
  comm_type: string;
  subject: string | null;
  client_id: string;
  contact_name: string;
}

const AdminCompanyDetail = () => {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const { orgId } = useOrgId();
  const { user } = useAuth();

  const [company, setCompany] = useState<Company | null>(null);
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [notes, setNotes] = useState<CommNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showLinkContact, setShowLinkContact] = useState(false);
  const [availableContacts, setAvailableContacts] = useState<LinkedContact[]>([]);
  const [contactSearch, setContactSearch] = useState("");

  // Edit form
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editIndustry, setEditIndustry] = useState("");
  const [editNotes, setEditNotes] = useState("");

  const fetchCompany = useCallback(async () => {
    if (!companyId) return;
    const { data, error } = await (supabase.from("companies") as any)
      .select("*")
      .eq("id", companyId)
      .maybeSingle();
    if (error || !data) { toast.error("Company not found"); navigate("/admin/companies"); return; }
    setCompany(data);
    setEditName(data.name);
    setEditEmail(data.email || "");
    setEditPhone(data.phone || "");
    setEditWebsite(data.website || "");
    setEditAddress(data.address || "");
    setEditIndustry(data.industry || "");
    setEditNotes(data.notes || "");
  }, [companyId, navigate]);

  const fetchContacts = useCallback(async () => {
    if (!companyId) return;
    const { data } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email, phone, client_type")
      .eq("company_id", companyId as any)
      .order("first_name");
    setContacts((data || []) as LinkedContact[]);
  }, [companyId]);

  const fetchNotes = useCallback(async () => {
    if (!companyId) return;
    // Get contact IDs linked to this company
    const { data: linked } = await supabase
      .from("clients")
      .select("id, first_name, last_name")
      .eq("company_id", companyId as any);

    if (!linked || linked.length === 0) { setNotes([]); return; }

    const contactIds = linked.map((c: any) => c.id);
    const nameMap: Record<string, string> = {};
    linked.forEach((c: any) => { nameMap[c.id] = `${c.first_name} ${c.last_name || ""}`.trim(); });

    const { data: comms } = await supabase
      .from("client_comments")
      .select("id, content, created_at, comm_type, subject, client_id")
      .in("client_id", contactIds)
      .order("created_at", { ascending: false })
      .limit(50);

    setNotes((comms || []).map((n: any) => ({
      ...n,
      contact_name: nameMap[n.client_id] || "Unknown",
    })));
  }, [companyId]);

  useEffect(() => {
    const load = async () => {
      await fetchCompany();
      await fetchContacts();
      await fetchNotes();
      setLoading(false);
    };
    load();
  }, [fetchCompany, fetchContacts, fetchNotes]);

  const handleSave = async () => {
    if (!editName.trim()) { toast.error("Name is required"); return; }
    setSaving(true);
    const { error } = await (supabase.from("companies") as any)
      .update({
        name: editName.trim(),
        email: editEmail.trim() || null,
        phone: editPhone.trim() || null,
        website: editWebsite.trim() || null,
        address: editAddress.trim() || null,
        industry: editIndustry.trim() || null,
        notes: editNotes.trim() || null,
      })
      .eq("id", companyId);
    setSaving(false);
    if (error) { toast.error("Failed to update company"); return; }
    toast.success("Company updated");
    setEditing(false);
    fetchCompany();
  };

  const handleDelete = async () => {
    const { error } = await (supabase.from("companies") as any).delete().eq("id", companyId);
    if (error) { toast.error("Failed to delete company"); return; }
    toast.success("Company deleted");
    navigate("/admin/companies");
  };

  const handleUnlink = async (contactId: string) => {
    const { error } = await supabase
      .from("clients")
      .update({ company_id: null } as any)
      .eq("id", contactId);
    if (error) { toast.error("Failed to unlink contact"); return; }
    toast.success("Contact unlinked");
    fetchContacts();
    fetchNotes();
  };

  const openLinkDialog = async () => {
    if (!orgId) return;
    const { data } = await supabase
      .from("clients")
      .select("id, first_name, last_name, email, phone, client_type")
      .eq("org_id", orgId)
      .is("company_id", null)
      .order("first_name");
    setAvailableContacts((data || []) as LinkedContact[]);
    setContactSearch("");
    setShowLinkContact(true);
  };

  const handleLinkContact = async (contactId: string) => {
    const { error } = await supabase
      .from("clients")
      .update({ company_id: companyId } as any)
      .eq("id", contactId);
    if (error) { toast.error("Failed to link contact"); return; }
    toast.success("Contact linked");
    setShowLinkContact(false);
    fetchContacts();
    fetchNotes();
  };

  const commTypeLabel: Record<string, string> = {
    call: "📞 Call", email: "✉️ Email", text: "💬 Text",
    voicemail: "📱 Voicemail", other: "📝 Note",
    instagram: "📸 Instagram", facebook: "📘 Facebook",
    x: "𝕏 X DM", linkedin: "💼 LinkedIn",
  };

  if (loading) {
    return (
      <div>
        <AdminPageHeader title="Company" subtitle="" />
        <div className="space-y-4">
          {[1, 2, 3].map(i => <div key={i} className="h-24 bg-muted animate-pulse rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (!company) return null;

  const filteredAvailable = availableContacts.filter(c => {
    if (!contactSearch.trim()) return true;
    const q = contactSearch.toLowerCase();
    return `${c.first_name} ${c.last_name || ""}`.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q);
  });

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <Button variant="ghost" size="sm" onClick={() => navigate("/admin/companies")} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Companies
        </Button>
      </div>

      {/* Company Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center">
            <Building2 className="w-7 h-7 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-foreground">{company.name}</h1>
            {company.industry && <p className="text-sm text-muted-foreground">{company.industry}</p>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditing(true)} className="gap-1.5">
            <Pencil className="w-3.5 h-3.5" /> Edit
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowDelete(true)} className="gap-1.5 text-destructive hover:text-destructive">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Company Info */}
        <div className="space-y-5">
          <div className="p-5 rounded-xl border border-border bg-card space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Company Info</h3>
            {company.email && (
              <div className="flex items-center gap-2 text-sm"><Mail className="w-4 h-4 text-muted-foreground" /> {company.email}</div>
            )}
            {company.phone && (
              <div className="flex items-center gap-2 text-sm"><Phone className="w-4 h-4 text-muted-foreground" /> {formatPhone(company.phone)}</div>
            )}
            {company.website && (
              <div className="flex items-center gap-2 text-sm"><Globe className="w-4 h-4 text-muted-foreground" />
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline truncate">{company.website}</a>
              </div>
            )}
            {company.address && (
              <div className="flex items-center gap-2 text-sm"><MapPin className="w-4 h-4 text-muted-foreground" /> {company.address}</div>
            )}
            {company.notes && (
              <p className="text-sm text-muted-foreground pt-2 border-t border-border">{company.notes}</p>
            )}
            {!company.email && !company.phone && !company.website && !company.address && !company.notes && (
              <p className="text-sm text-muted-foreground">No details added yet.</p>
            )}
          </div>
        </div>

        {/* Middle: Linked Contacts */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-foreground">Linked Contacts ({contacts.length})</h3>
            <Button variant="outline" size="sm" onClick={openLinkDialog} className="gap-1.5">
              <UserPlus className="w-3.5 h-3.5" /> Link Contact
            </Button>
          </div>

          {contacts.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-border rounded-xl">
              <p className="text-sm text-muted-foreground">No contacts linked yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {contacts.map(contact => (
                <div key={contact.id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card group hover:bg-muted/30 transition-colors">
                  <GravatarAvatar email={contact.email} name={`${contact.first_name} ${contact.last_name || ""}`} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/admin/clients/${contact.id}`} className="text-sm font-medium text-foreground hover:text-primary transition-colors">
                      {contact.first_name} {contact.last_name || ""}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">{contact.email || contact.phone || "No contact info"}</p>
                  </div>
                  <Badge variant="secondary" className="text-[10px] capitalize">{contact.client_type}</Badge>
                  <Button
                    variant="ghost" size="icon"
                    className="w-7 h-7 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleUnlink(contact.id)}
                  >
                    <X className="w-3.5 h-3.5 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Aggregated Communications */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-foreground">Communications Timeline</h3>

          {notes.length === 0 ? (
            <div className="text-center py-10 border border-dashed border-border rounded-xl">
              <p className="text-sm text-muted-foreground">No communications yet. Link contacts to see their activity here.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {notes.map(note => (
                <div key={note.id} className="p-3 rounded-lg border border-border bg-card">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-primary">{note.contact_name}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(note.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-xs text-muted-foreground">{commTypeLabel[note.comm_type] || "📝 Note"}</span>
                    {note.subject && <span className="text-xs text-foreground font-medium">— {note.subject}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-3">{note.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Company</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2 pb-20">
            <div>
              <Label>Company Name *</Label>
              <Input value={editName} onChange={e => setEditName(e.target.value)} className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Email</Label><Input value={editEmail} onChange={e => setEditEmail(e.target.value)} className="mt-1" /></div>
              <div><Label>Phone</Label><Input value={editPhone} onChange={e => setEditPhone(e.target.value)} className="mt-1" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Website</Label><Input value={editWebsite} onChange={e => setEditWebsite(e.target.value)} className="mt-1" /></div>
              <div><Label>Industry</Label><Input value={editIndustry} onChange={e => setEditIndustry(e.target.value)} className="mt-1" /></div>
            </div>
            <div><Label>Address</Label><Input value={editAddress} onChange={e => setEditAddress(e.target.value)} className="mt-1" /></div>
            <div><Label>Notes</Label><Textarea value={editNotes} onChange={e => setEditNotes(e.target.value)} className="mt-1" rows={3} /></div>
            <div className="sticky bottom-0 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 px-4 sm:px-6 py-3 bg-background/95 backdrop-blur-sm border-t border-border flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving} className="gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <Save className="w-4 h-4" /> Save
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDelete} onOpenChange={setShowDelete}>
        <AlertContent>
          <AlertDialogHeader>
            <AlertTitle>Delete Company?</AlertTitle>
            <AlertDialogDescription>
              This will delete "{company.name}" and unlink all associated contacts. The contacts themselves will not be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertContent>
      </AlertDialog>

      {/* Link Contact Dialog */}
      <Dialog open={showLinkContact} onOpenChange={setShowLinkContact}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Link Contact to {company.name}</DialogTitle>
          </DialogHeader>
          <Input
            placeholder="Search contacts..."
            value={contactSearch}
            onChange={e => setContactSearch(e.target.value)}
            className="mt-2"
          />
          <div className="max-h-72 overflow-y-auto mt-2 space-y-1">
            {filteredAvailable.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No unlinked contacts found</p>
            ) : (
              filteredAvailable.map(c => (
                <button
                  key={c.id}
                  onClick={() => handleLinkContact(c.id)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-muted/50 transition-colors text-left"
                >
                  <GravatarAvatar email={c.email} name={`${c.first_name} ${c.last_name || ""}`} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{c.first_name} {c.last_name || ""}</p>
                    <p className="text-xs text-muted-foreground truncate">{c.email || "No email"}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminCompanyDetail;
