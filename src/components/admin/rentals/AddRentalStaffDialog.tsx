import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useOrgId } from "@/hooks/useOrgId";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
}

const ROLES = ["Setup", "Delivery", "Pickup", "Teardown", "On-site"];

const AddRentalStaffDialog = ({ open, onOpenChange, orderId }: Props) => {
  const qc = useQueryClient();
  const { orgId } = useOrgId();
  const [userId, setUserId] = useState("");
  const [role, setRole] = useState("Setup");
  const [scheduledStart, setScheduledStart] = useState("");
  const [scheduledEnd, setScheduledEnd] = useState("");
  const [notes, setNotes] = useState("");

  const { data: staffMembers = [] } = useQuery({
    queryKey: ["staff-roster", orgId],
    queryFn: async () => {
      if (!orgId) return [];
      const { data: staffProfiles } = await supabase
        .from("staff_profiles")
        .select("user_id, position")
        .eq("org_id", orgId);
      if (!staffProfiles?.length) return [];

      const userIds = staffProfiles.map((s) => s.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", userIds);

      return (profiles ?? []).map((p) => {
        const sp = staffProfiles.find((s) => s.user_id === p.id);
        return { ...p, position: sp?.position };
      });
    },
    enabled: open && !!orgId,
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error("Select a staff member");
      if (!orgId) throw new Error("No org");
      const { error } = await supabase.from("rental_staff_assignments").insert({
        order_id: orderId,
        org_id: orgId,
        user_id: userId,
        role,
        scheduled_start: scheduledStart || null,
        scheduled_end: scheduledEnd || null,
        notes: notes || null,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rental-staff", orderId] });
      toast.success("Staff assigned");
      onOpenChange(false);
      setUserId("");
      setRole("Setup");
      setScheduledStart("");
      setScheduledEnd("");
      setNotes("");
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Assign Staff</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Staff Member</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger><SelectValue placeholder="Select staff" /></SelectTrigger>
              <SelectContent>
                {staffMembers.map((s: any) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name || s.email}{s.position ? ` — ${s.position}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Shift Start</Label>
              <Input type="datetime-local" value={scheduledStart} onChange={(e) => setScheduledStart(e.target.value)} />
            </div>
            <div>
              <Label>Shift End</Label>
              <Input type="datetime-local" value={scheduledEnd} onChange={(e) => setScheduledEnd(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes..." rows={2} />
          </div>
          <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? "Assigning…" : "Assign Staff"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddRentalStaffDialog;
