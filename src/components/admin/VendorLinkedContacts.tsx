import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Link } from "react-router-dom";
import GravatarAvatar from "@/components/admin/GravatarAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { UserPlus, X, Users, Sparkles } from "lucide-react";
import { toast } from "sonner";

interface LinkedContact {
  id: string;
  client_id: string;
  is_primary: boolean;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  client_type: string;
}

interface AvailableContact {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  client_type: string;
  company_name: string | null;
}

interface VendorLinkedContactsProps {
  vendorId: string;
  vendorName: string;
  onContactsChange?: (contacts: LinkedContact[]) => void;
}

const VendorLinkedContacts = ({ vendorId, vendorName, onContactsChange }: VendorLinkedContactsProps) => {
  const { orgId } = useOrgId();
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [showLink, setShowLink] = useState(false);
  const [available, setAvailable] = useState<AvailableContact[]>([]);
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState<AvailableContact[]>([]);

  const fetchLinked = useCallback(async () => {
    if (!vendorId) return;
    const { data } = await (supabase
      .from("vendor_contacts" as any)
      .select("id, client_id, is_primary, clients:client_id(first_name, last_name, email, phone, client_type)")
      .eq("vendor_id", vendorId)
      .order("created_at") as any);

    const mapped = (data || []).map((vc: any) => ({
      id: vc.id,
      client_id: vc.client_id,
      is_primary: vc.is_primary,
      first_name: vc.clients?.first_name || "",
      last_name: vc.clients?.last_name || null,
      email: vc.clients?.email || null,
      phone: vc.clients?.phone || null,
      client_type: vc.clients?.client_type || "lead",
    }));
    setContacts(mapped);
    onContactsChange?.(mapped);
  }, [vendorId, onContactsChange]);

  useEffect(() => { fetchLinked(); }, [fetchLinked]);

  const openLinkDialog = async () => {
    if (!orgId) return;
    const linkedIds = contacts.map(c => c.client_id);

    // Paginate to bypass the 1000-row default limit so newly created
    // and older contacts both appear in the link dialog.
    const PAGE = 1000;
    const allRows: AvailableContact[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("clients")
        .select("id, first_name, last_name, email, phone, client_type, company_name")
        .eq("org_id", orgId)
        .order("first_name")
        .range(from, from + PAGE - 1);
      if (error) break;
      const batch = (data || []) as AvailableContact[];
      allRows.push(...batch);
      if (batch.length < PAGE) break;
    }

    const all = allRows.filter(c => !linkedIds.includes(c.id));
    setAvailable(all);

    // Auto-suggest contacts whose company_name matches vendor name
    const nameLower = vendorName.toLowerCase().trim();
    const matched = all.filter(c =>
      c.company_name && c.company_name.toLowerCase().trim() === nameLower
    );
    setSuggestions(matched);
    setSearch("");
    setShowLink(true);
  };

  const handleLink = async (clientId: string) => {
    const { error } = await (supabase.from("vendor_contacts" as any).insert({
      vendor_id: vendorId,
      client_id: clientId,
    }) as any);
    if (error) {
      if (error.code === "23505") toast.error("Contact already linked");
      else toast.error("Failed to link contact");
      return;
    }
    toast.success("Contact linked");
    setAvailable(prev => prev.filter(c => c.id !== clientId));
    setSuggestions(prev => prev.filter(c => c.id !== clientId));
    fetchLinked();
  };

  const handleUnlink = async (vcId: string) => {
    await (supabase.from("vendor_contacts" as any).delete().eq("id", vcId) as any);
    toast.success("Contact unlinked");
    fetchLinked();
  };

  const filtered = available.filter(c => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${c.first_name} ${c.last_name || ""}`.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.company_name?.toLowerCase().includes(q);
  });

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center">
            <Users className="w-3.5 h-3.5 text-indigo-600" />
          </div>
          <div>
            <p className="text-sm font-medium">Linked Contacts</p>
            <p className="text-xs text-muted-foreground">{contacts.length} contact{contacts.length !== 1 ? "s" : ""}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={openLinkDialog} className="gap-1.5">
          <UserPlus className="w-3.5 h-3.5" /> Link
        </Button>
      </div>

      {contacts.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed p-6 text-center">
          <p className="text-sm text-muted-foreground">No contacts linked. Link contacts to see their combined activity.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {contacts.map(c => (
            <div key={c.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-background group hover:bg-muted/30 transition-colors">
              <GravatarAvatar email={c.email} name={`${c.first_name} ${c.last_name || ""}`} size={32} />
              <div className="min-w-0 flex-1">
                <Link to={`/admin/clients/${c.client_id}`} className="text-sm font-medium text-foreground hover:text-primary transition-colors">
                  {c.first_name} {c.last_name || ""}
                </Link>
                <p className="text-xs text-muted-foreground truncate">{c.email || c.phone || "No contact info"}</p>
              </div>
              <Badge variant="secondary" className="text-[10px] capitalize shrink-0">{c.client_type}</Badge>
              {c.is_primary && <Badge className="text-[10px] shrink-0">Primary</Badge>}
              <button
                onClick={() => handleUnlink(c.id)}
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Link Contact Dialog */}
      <Dialog open={showLink} onOpenChange={setShowLink}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Link Contact to {vendorName}</DialogTitle>
          </DialogHeader>

          {/* Auto-suggestions */}
          {suggestions.length > 0 && (
            <div className="mt-2 space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span className="font-medium">Suggested matches</span>
              </div>
              {suggestions.map(c => (
                <button
                  key={c.id}
                  onClick={() => handleLink(c.id)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30 hover:bg-amber-100 dark:hover:bg-amber-900/20 transition-colors text-left"
                >
                  <GravatarAvatar email={c.email} name={`${c.first_name} ${c.last_name || ""}`} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{c.first_name} {c.last_name || ""}</p>
                    <p className="text-xs text-muted-foreground truncate">{c.email || "No email"}</p>
                  </div>
                  <Badge variant="outline" className="text-[10px]">{c.company_name}</Badge>
                </button>
              ))}
              <div className="border-b border-border" />
            </div>
          )}

          <Input
            placeholder="Search contacts..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="mt-2"
          />
          <div className="max-h-72 overflow-y-auto mt-2 space-y-1">
            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No contacts found</p>
            ) : (
              filtered.slice(0, 50).map(c => (
                <button
                  key={c.id}
                  onClick={() => handleLink(c.id)}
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

export default VendorLinkedContacts;
