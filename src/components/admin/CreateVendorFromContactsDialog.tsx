import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Loader2, Building2 } from "lucide-react";
import { toast } from "sonner";

interface Contact {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company_name: string | null;
  website: string | null;
  address: string | null;
  instagram: string | null;
  facebook: string | null;
  x_handle: string | null;
  linkedin: string | null;
  tiktok: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactIds: string[];
  onCreated?: (vendorId: string) => void;
}

const fmtName = (c: Contact) =>
  `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || c.email || "Unnamed";

const CreateVendorFromContactsDialog = ({ open, onOpenChange, contactIds, onCreated }: Props) => {
  const navigate = useNavigate();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [primaryId, setPrimaryId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (!open || contactIds.length === 0) return;
    setLoading(true);
    setPrimaryId("");
    (async () => {
      const { data } = await supabase
        .from("clients")
        .select("id, first_name, last_name, email, phone, company_name, website, address, instagram, facebook, x_handle, linkedin, tiktok")
        .in("id", contactIds);
      const sorted = (data || []).sort(
        (a: any, b: any) => contactIds.indexOf(a.id) - contactIds.indexOf(b.id),
      );
      setContacts(sorted as Contact[]);
      if (sorted[0]) setPrimaryId(sorted[0].id);
      setLoading(false);
    })();
  }, [open, contactIds]);

  const primary = useMemo(
    () => contacts.find((c) => c.id === primaryId),
    [contacts, primaryId],
  );

  // Pre-fill from primary whenever it changes.
  useEffect(() => {
    if (!primary) return;
    setName(primary.company_name || `${primary.last_name || fmtName(primary)} Group`);
    setEmail(primary.email || "");
    setPhone(primary.phone || "");
    setWebsite(primary.website || "");
    setAddress(primary.address || "");
  }, [primaryId]); // eslint-disable-line

  const handleCreate = async () => {
    if (!name.trim()) { toast.error("Company name is required"); return; }
    if (!primary) return;
    setSaving(true);

    const { data: vendor, error: vErr } = await (supabase
      .from("vendors") as any)
      .insert({
        name: name.trim(),
        category: category.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        website: website.trim() || null,
        address: address.trim() || null,
        instagram: primary.instagram || null,
        facebook: primary.facebook || null,
        x_handle: primary.x_handle || null,
        linkedin: primary.linkedin || null,
        tiktok: primary.tiktok || null,
      })
      .select("id")
      .single();

    if (vErr || !vendor) {
      setSaving(false);
      toast.error(`Failed to create company: ${vErr?.message || "Unknown"}`);
      return;
    }

    const links = contacts.map((c) => ({
      vendor_id: vendor.id,
      client_id: c.id,
      is_primary: c.id === primaryId,
    }));
    const { error: lErr } = await (supabase.from("vendor_contacts") as any).insert(links);

    setSaving(false);
    if (lErr) {
      toast.error(`Company created but linking failed: ${lErr.message}`);
    } else {
      toast.success(`Company "${name}" created with ${contacts.length} linked contact${contacts.length > 1 ? "s" : ""}`, {
        action: { label: "View Company", onClick: () => navigate(`/admin/companies/${vendor.id}`) },
      });
    }
    onCreated?.(vendor.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Create Company from {contactIds.length} contacts
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4 mt-2">
            <div>
              <Label>Primary Contact</Label>
              <RadioGroup value={primaryId} onValueChange={setPrimaryId} className="mt-2 space-y-1.5">
                {contacts.map((c) => (
                  <label
                    key={c.id}
                    className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer text-sm transition-colors ${
                      primaryId === c.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <RadioGroupItem value={c.id} />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{fmtName(c)}</div>
                      <div className="text-xs text-muted-foreground truncate">{c.email || c.phone || "—"}</div>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            </div>

            <div>
              <Label>Company Name *</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Catering" className="mt-1" />
              </div>
              <div>
                <Label>Email</Label>
                <Input value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Website</Label>
                <Input value={website} onChange={(e) => setWebsite(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Address</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
              <Button onClick={handleCreate} disabled={saving} className="gap-2">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Company
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreateVendorFromContactsDialog;
