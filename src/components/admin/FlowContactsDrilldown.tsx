import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, ExternalLink } from "lucide-react";
import BulkActionBar from "@/components/admin/BulkActionBar";
import MergeContactsDialog from "@/components/admin/MergeContactsDialog";
import CreateVendorFromContactsDialog from "@/components/admin/CreateVendorFromContactsDialog";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";

interface Contact {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  client_type: string;
}

interface FlowContactsDrilldownProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  contactIds: string[];
}

const TYPE_COLORS: Record<string, string> = {
  lead: "bg-blue-500/10 text-blue-700",
  booked: "bg-emerald-500/10 text-emerald-700",
  current: "bg-violet-500/10 text-violet-700",
  past: "bg-muted text-muted-foreground",
};

const FlowContactsDrilldown = ({ open, onOpenChange, title, contactIds }: FlowContactsDrilldownProps) => {
  const navigate = useNavigate();
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [tags, setTags] = useState<{ id: string; name: string; color: string }[]>([]);
  const [mergeIds, setMergeIds] = useState<string[] | null>(null);
  const [vendorIds, setVendorIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open || contactIds.length === 0) return;
    fetchContacts();
    fetchTags();
    setSelectedIds(new Set());
  }, [open, contactIds]);

  const fetchContacts = async () => {
    setLoading(true);
    const uniqueIds = [...new Set(contactIds)];
    let allContacts: Contact[] = [];
    for (let i = 0; i < uniqueIds.length; i += 50) {
      const chunk = uniqueIds.slice(i, i + 50);
      const { data } = await (supabase.from("clients") as any)
        .select("id, first_name, last_name, email, client_type")
        .in("id", chunk)
        .order("first_name");
      if (data) allContacts = allContacts.concat(data);
    }
    setContacts(allContacts);
    setLoading(false);
  };

  const fetchTags = async () => {
    const { data } = await (supabase.from("tags") as any)
      .select("id, name, color")
      .order("name");
    if (data) setTags(data);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedIds.size === contacts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(contacts.map(c => c.id)));
    }
  };

  const selectedContacts = contacts.filter(c => selectedIds.has(c.id));
  // Index-aligned with selectedContactIds so tokens match the right recipient
  const selectedContactIds = selectedContacts.map(c => c.id);
  const selectedEmails = selectedContacts.map(c => c.email || "");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {title}
            <Badge variant="secondary" className="text-xs">{contacts.length} contact{contacts.length !== 1 ? "s" : ""}</Badge>
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No contacts found.</p>
        ) : (
          <>
            {/* Bulk action bar */}
            {selectedIds.size > 0 && (
              <div className="-mx-6 px-6 py-2 border-b border-border bg-muted/30">
                <BulkActionBar
                  selectedCount={selectedIds.size}
                  totalCount={contacts.length}
                  onSelectAll={toggleAll}
                  onClearSelection={() => setSelectedIds(new Set())}
                  selectedEmails={selectedEmails}
                  selectedIds={selectedContactIds}
                  tags={tags}
                  tagConfig={{ table: "contact_tags", fkColumn: "client_id" }}
                  csvData={selectedContacts.map(c => ({
                    "First Name": c.first_name,
                    "Last Name": c.last_name || "",
                    "Email": c.email || "",
                    "Type": c.client_type,
                  }))}
                  csvFilename="flow-contacts-export.csv"
                  onTagsAdded={fetchContacts}
                  userId={user?.id || ""}
                  onEmailSent={fetchContacts}
                  onMergeContacts={(ids) => setMergeIds(ids)}
                  onCreateVendor={(ids) => setVendorIds(ids)}
                />
              </div>
            )}

            <div className="flex-1 overflow-auto -mx-6 px-6">
              {/* Select all header */}
              <div className="flex items-center gap-3 py-2 border-b border-border sticky top-0 bg-background z-10">
                <Checkbox
                  checked={selectedIds.size === contacts.length && contacts.length > 0}
                  onCheckedChange={toggleAll}
                />
                <span className="text-xs text-muted-foreground">
                  {selectedIds.size > 0 ? `${selectedIds.size} selected` : `${contacts.length} contacts`}
                </span>
              </div>

              {/* Contact rows */}
              <div className="divide-y divide-border">
                {contacts.map(contact => (
                  <div
                    key={contact.id}
                    className="flex items-center gap-3 py-2.5 hover:bg-muted/30 transition-colors cursor-pointer"
                    onClick={() => toggleSelect(contact.id)}
                  >
                    <Checkbox
                      checked={selectedIds.has(contact.id)}
                      onCheckedChange={() => toggleSelect(contact.id)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">
                        {contact.first_name} {contact.last_name || ""}
                      </p>
                      {contact.email && (
                        <p className="text-xs text-muted-foreground truncate">{contact.email}</p>
                      )}
                    </div>
                    <Badge variant="secondary" className={`text-[10px] shrink-0 ${TYPE_COLORS[contact.client_type] || ""}`}>
                      {contact.client_type}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenChange(false);
                        navigate(`/admin/clients/${contact.id}`);
                      }}
                    >
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </DialogContent>

      <MergeContactsDialog
        open={!!mergeIds}
        onOpenChange={(o) => { if (!o) setMergeIds(null); }}
        contactIds={mergeIds || []}
        onMerged={() => { setSelectedIds(new Set()); fetchContacts(); }}
      />

      <CreateVendorFromContactsDialog
        open={!!vendorIds}
        onOpenChange={(o) => { if (!o) setVendorIds(null); }}
        contactIds={vendorIds || []}
        onCreated={() => { setSelectedIds(new Set()); fetchContacts(); }}
      />
    </Dialog>
  );
};

export default FlowContactsDrilldown;
