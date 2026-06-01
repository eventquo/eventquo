import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

interface Props {
  requesterRole: "admin" | "partner_admin" | "client" | "vendor" | "staff";
  orgId?: string | null;
  partnerId?: string | null;
  onCreated: () => void;
  onCancel: () => void;
}

export default function TicketComposer({ requesterRole, orgId, partnerId, onCreated, onCancel }: Props) {
  const [subject, setSubject] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!subject.trim() || !description.trim()) {
      toast.error("Subject and description are required");
      return;
    }
    setSubmitting(true);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { toast.error("Not signed in"); setSubmitting(false); return; }

    const { data: profile } = await supabase
      .from("profiles").select("full_name, email").eq("id", u.user.id).maybeSingle();

    const { data: ticket, error } = await supabase
      .from("support_tickets")
      .insert({
        org_id: orgId ?? null,
        partner_id: partnerId ?? null,
        requester_user_id: u.user.id,
        requester_email: profile?.email || u.user.email || "unknown@unknown.com",
        requester_name: profile?.full_name || u.user.email,
        requester_role: requesterRole,
        subject: subject.trim(),
        description_html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
        priority,
        source: "portal",
      })
      .select("id")
      .single();

    if (error || !ticket) {
      toast.error(error?.message || "Failed to create ticket");
      setSubmitting(false);
      return;
    }

    await supabase.from("support_ticket_messages").insert({
      ticket_id: ticket.id,
      author_user_id: u.user.id,
      author_name: profile?.full_name || u.user.email,
      author_email: profile?.email || u.user.email,
      author_role: requesterRole,
      body_html: `<p>${description.replace(/\n/g, "<br/>")}</p>`,
      is_internal_note: false,
    });

    toast.success("Ticket submitted");
    setSubmitting(false);
    onCreated();
  };

  return (
    <div className="space-y-4">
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
        <Label className="text-xs">Describe the issue</Label>
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={6}
          placeholder="What happened? What did you expect? Steps to reproduce…"
        />
      </div>
      <div className="flex gap-2 justify-end">
        <Button variant="outline" onClick={onCancel} disabled={submitting}>Cancel</Button>
        <Button onClick={submit} disabled={submitting}>
          {submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          Submit ticket
        </Button>
      </div>
    </div>
  );
}
