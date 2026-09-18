import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import UpgradeGate from "@/components/admin/UpgradeGate";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Users, Plus, Trash2, Loader2, ListChecks, Filter } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";

interface NewsletterList {
  id: string;
  name: string;
  description: string | null;
  source_type: string;
  contact_count: number;
  updated_at: string;
}

interface Contact {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
}

const AdminNewsletterListsInner = () => {
  const { orgId } = useOrgId();
  const [lists, setLists] = useState<NewsletterList[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [managingList, setManagingList] = useState<NewsletterList | null>(null);
  const [members, setMembers] = useState<Contact[]>([]);
  const [allContacts, setAllContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState("");
  const [loadingMembers, setLoadingMembers] = useState(false);

  const fetchLists = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data } = await (supabase.from("newsletter_lists" as any)
      .select("id, name, description, source_type, contact_count, updated_at")
      .eq("org_id", orgId)
      .order("updated_at", { ascending: false }) as any);
    setLists((data as any) || []);
    setLoading(false);
  };

  useEffect(() => { fetchLists(); }, [orgId]);

  const createList = async () => {
    if (!orgId || !newName.trim()) return;
    setCreating(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await (supabase.from("newsletter_lists" as any).insert({
      org_id: orgId,
      name: newName.trim(),
      description: newDesc.trim() || null,
      source_type: "manual",
      created_by: user?.id,
    } as any) as any);
    setCreating(false);
    if (error) { toast.error("Failed to create list"); return; }
    setNewName(""); setNewDesc("");
    toast.success("List created");
    fetchLists();
  };

  const deleteList = async (id: string) => {
    if (!confirm("Delete this list? This cannot be undone.")) return;
    await (supabase.from("newsletter_lists" as any).delete().eq("id", id) as any);
    toast.success("List deleted");
    fetchLists();
  };

  const openManage = async (list: NewsletterList) => {
    setManagingList(list);
    setLoadingMembers(true);
    if (!orgId) return;
    const membersRes = await (supabase.from("newsletter_list_members" as any)
      .select("contact_id, clients:contact_id(id, first_name, last_name, email)")
      .eq("list_id", list.id) as any);

    // Page through all contacts (Supabase caps at 1000/req)
    const PAGE = 1000;
    let from = 0;
    const all: any[] = [];
    while (true) {
      const { data, error } = await supabase.from("clients")
        .select("id, first_name, last_name, email")
        .eq("org_id", orgId).not("email", "is", null)
        .order("first_name").range(from, from + PAGE - 1);
      if (error || !data || data.length === 0) break;
      all.push(...data);
      if (data.length < PAGE) break;
      from += PAGE;
    }
    setMembers(((membersRes.data as any) || []).map((m: any) => m.clients).filter(Boolean));
    setAllContacts(all);
    setLoadingMembers(false);
  };

  const toggleMember = async (contactId: string, isMember: boolean) => {
    if (!managingList || !orgId) return;
    if (isMember) {
      await (supabase.from("newsletter_list_members" as any)
        .delete().eq("list_id", managingList.id).eq("contact_id", contactId) as any);
      setMembers((prev) => prev.filter((c) => c.id !== contactId));
    } else {
      await (supabase.from("newsletter_list_members" as any)
        .insert({ list_id: managingList.id, contact_id: contactId, org_id: orgId } as any) as any);
      const c = allContacts.find((c) => c.id === contactId);
      if (c) setMembers((prev) => [...prev, c]);
    }
  };

  const memberIds = new Set(members.map((m) => m.id));
  const filtered = search
    ? allContacts.filter((c) => {
        const s = search.toLowerCase();
        return (c.first_name || "").toLowerCase().includes(s) ||
               (c.last_name || "").toLowerCase().includes(s) ||
               (c.email || "").toLowerCase().includes(s);
      })
    : allContacts.slice(0, 100);

  return (
    <div className="min-h-screen bg-transparent">
      <AdminPageHeader
        title="Newsletter Lists"
        subtitle="Curate reusable contact lists for your newsletter broadcasts."
        icon={ListChecks}
        backTo="/admin/newsletters"
        backLabel="Back to Newsletters"
      >
        <Button asChild size="sm">
          <Link to="/admin/newsletters/lists/build">
            <Filter className="w-4 h-4 mr-1.5" /> Build from filters
          </Link>
        </Button>
      </AdminPageHeader>

      <div className="grid gap-4 md:grid-cols-2 mt-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-semibold text-foreground mb-3">Create new list</h3>
          <div className="space-y-2.5">
            <div>
              <Label className="text-xs">Name</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Past Clients 2024" />
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea value={newDesc} onChange={(e) => setNewDesc(e.target.value)} rows={2} placeholder="Optional" />
            </div>
            <Button size="sm" onClick={createList} disabled={creating || !newName.trim()}>
              {creating ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
              Create list
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="text-sm font-semibold text-foreground mb-3">Your lists</h3>
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
          ) : lists.length === 0 ? (
            <p className="text-sm text-muted-foreground">No lists yet.</p>
          ) : (
            <div className="divide-y divide-border">
              {lists.map((l) => (
                <div key={l.id} className="flex items-center gap-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{l.name}</p>
                    <p className="text-xs text-muted-foreground">{l.contact_count} contacts · updated {format(new Date(l.updated_at), "MMM d")}</p>
                  </div>
                  <Button size="sm" variant="ghost" asChild title="Add contacts via filters">
                    <Link to={`/admin/newsletters/lists/build?listId=${l.id}`}>
                      <Filter className="w-3.5 h-3.5" />
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openManage(l)}>
                    <Users className="w-3.5 h-3.5 mr-1.5" /> Members
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteList(l.id)}>
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Dialog open={!!managingList} onOpenChange={(open) => !open && setManagingList(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Manage members — {managingList?.name}</DialogTitle>
          </DialogHeader>
          {loadingMembers ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm p-4"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
          ) : (
            <>
              <div className="flex-shrink-0">
                <p className="text-xs text-muted-foreground mb-2">{members.length} contacts on this list</p>
                <Input placeholder="Search contacts…" value={search} onChange={(e) => setSearch(e.target.value)} className="text-base" />
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-border border border-border rounded-md">
                {filtered.map((c) => {
                  const isMember = memberIds.has(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-3 px-3 py-2 hover:bg-muted/40 cursor-pointer">
                      <input type="checkbox" checked={isMember} onChange={() => toggleMember(c.id, isMember)} className="rounded" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{c.first_name} {c.last_name}</p>
                        <p className="text-xs text-muted-foreground truncate">{c.email}</p>
                      </div>
                    </label>
                  );
                })}
                {filtered.length === 0 && <p className="p-4 text-sm text-muted-foreground">No matching contacts.</p>}
              </div>
            </>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setManagingList(null); fetchLists(); }}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const AdminNewsletterLists = () => (
  <UpgradeGate minTier="package_two" featureName="Newsletters">
    <AdminNewsletterListsInner />
  </UpgradeGate>
);

export default AdminNewsletterLists;
