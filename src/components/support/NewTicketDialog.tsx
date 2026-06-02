import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";

interface Org { id: string; name: string; owner_id: string | null; contact_email: string | null; }
interface OrgUser { user_id: string; full_name: string | null; email: string | null; }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated?: (ticketId: string) => void;
}

export default function NewTicketDialog({ open, onOpenChange, onCreated }: Props) {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [orgSearch, setOrgSearch] = useState("");
  const [selectedOrg, setSelectedOrg] = useState<Org | null>(null);
  const [orgUsers, setOrgUsers] = useState<OrgUser[]>([]);
  const [requesterId, setRequesterId] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingOrgs, setLoadingOrgs] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoadingOrgs(true);
    supabase.from("organizations").select("id, name, owner_id, contact_email").order("name").limit(500)
      .then(({ data }) => { setOrgs((data as Org[]) || []); setLoadingOrgs(false); });
  }, [open]);

  useEffect(() => {
    if (!selectedOrg) { setOrgUsers([]); setRequesterId(""); return; }
    (async () => {
      const { data: roles } = await supabase
        .from("user_roles").select("user_id").eq("org_id", selectedOrg.id).eq("role", "admin");
      const ids = (roles || []).map((r: any) => r.user_id);
      if (!ids.length) { setOrgUsers([]); setRequesterId(""); return; }
      const { data: profs } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
      const list = (profs || []).map((p: any) => ({ user_id: p.id, full_name: p.full_name, email: p.email }));
      setOrgUsers(list);
      const owner = list.find((u) => u.user_id === selectedOrg.owner_id);
      setRequesterId((owner || list[0])?.user_id || "");
    })();
  }, [selectedOrg]);

  const reset = () => {
    setSelectedOrg(null); setOrgSearch(""); setOrgUsers([]); setRequesterId("");
    setSubject(""); setPriority("normal"); setDescription("");
  };

  const submit = async () => {
    if (!selectedOrg) { toast.error("Pick a subscriber"); return; }
    if (!subject.trim() || !description.trim()) { toast.error("Subject and description required"); return; }
    const requester = orgUsers.find((u) => u.user_id === requesterId);
    if (!requester?.email) { toast.error("Pick a requester with an email"); return; }
    setSubmitting(true);

    const { data: ticket, error } = await supabase
      .from("support_tickets")
      .insert({
        org_id: selectedOrg.id,
        requester_user_id: requester.user_id,
        requester_email: requester.email,
        requester_name: requester.full_name || requester.email,
        requester_role: "admin",
        subject: subject.trim(),
        description_html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
        priority,
        source: "manual",
      })
      .select("id")
      .single();

    if (error || !ticket) { toast.error(error?.message || "Failed"); setSubmitting(false); return; }

    const { data: u } = await supabase.auth.getUser();
    const { data: me } = await supabase.from("profiles").select("full_name, email").eq("id", u.user?.id || "").maybeSingle();
    await supabase.from("support_ticket_messages").insert({
      ticket_id: ticket.id,
      author_user_id: u.user?.id,
      author_name: me?.full_name || me?.email,
      author_email: me?.email,
      author_role: "rep",
      body_html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
      is_internal_note: false,
    });

    toast.success("Ticket created");
    setSubmitting(false);
    reset();
    onOpenChange(false);
    onCreated?.(ticket.id);
  };

  const filteredOrgs = orgs.filter((o) => !orgSearch || o.name.toLowerCase().includes(orgSearch.toLowerCase()));

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>New ticket</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-xs">Subscriber</Label>
            {selectedOrg ? (
              <div className="flex items-center justify-between border rounded-md px-3 py-2 mt-1">
                <div className="text-sm">{selectedOrg.name}</div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedOrg(null)}>Change</Button>
              </div>
            ) : (
              <>
                <div className="relative mt-1">
                  <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input value={orgSearch} onChange={(e) => setOrgSearch(e.target.value)} placeholder="Search organizations…" className="pl-8" />
                </div>
                <div className="mt-2 max-h-48 overflow-y-auto border rounded-md divide-y">
                  {loadingOrgs ? (
                    <div className="p-3 text-center"><Loader2 className="w-4 h-4 animate-spin inline" /></div>
                  ) : filteredOrgs.length === 0 ? (
                    <div className="p-3 text-xs text-muted-foreground text-center">No matches</div>
                  ) : filteredOrgs.slice(0, 50).map((o) => (
                    <button key={o.id} onClick={() => setSelectedOrg(o)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted">
                      {o.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {selectedOrg && (
            <div>
              <Label className="text-xs">Requester</Label>
              {orgUsers.length === 0 ? (
                <p className="text-xs text-muted-foreground mt-1">No admin users found for this organization.</p>
              ) : (
                <Select value={requesterId} onValueChange={setRequesterId}>
                  <SelectTrigger><SelectValue placeholder="Pick a requester" /></SelectTrigger>
                  <SelectContent>
                    {orgUsers.map((u) => (
                      <SelectItem key={u.user_id} value={u.user_id}>
                        {u.full_name || u.email} {u.email && u.full_name ? `· ${u.email}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div>
            <Label className="text-xs">Subject</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Short summary…" />
          </div>
          <div>
            <Label className="text-xs">Priority</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={5} placeholder="What is this ticket about…" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
          <Button onClick={submit} disabled={submitting || !selectedOrg || !subject.trim() || !description.trim()}>
            {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Create ticket
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
