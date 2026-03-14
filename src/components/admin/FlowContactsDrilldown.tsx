import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, Tag, UserCog, CheckSquare } from "lucide-react";
import BulkActionBar from "@/components/admin/BulkActionBar";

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

const FlowContactsDrilldown = ({ open, onOpenChange, title, contactIds }: FlowContactsDrilldownProps) => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open || contactIds.length === 0) return;
    fetchContacts();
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

  const TYPE_COLORS: Record<string, string> = {
    lead: "bg-blue-500/10 text-blue-700",
    booked: "bg-emerald-500/10 text-emerald-700",
    current: "bg-violet-500/10 text-violet-700",
    past: "bg-muted text-muted-foreground",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {title}
            <Badge variant="secondary" className="text-xs">{contactIds.length} contact{contactIds.length !== 1 ? "s" : ""}</Badge>
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">No contacts found.</p>
        ) : (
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
                  className="flex items-center gap-3 py-2.5 hover:bg-muted/30 transition-colors"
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
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bulk action bar when items selected */}
        {selectedIds.size > 0 && (
          <div className="border-t pt-3 mt-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground">{selectedIds.size} selected —</span>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs h-7"
                onClick={() => {
                  // Navigate to contacts with these IDs pre-selected
                  const ids = [...selectedIds].join(",");
                  window.location.href = `/admin/clients?selected=${ids}`;
                }}
              >
                <UserCog className="w-3 h-3" />
                View in Contacts
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default FlowContactsDrilldown;
