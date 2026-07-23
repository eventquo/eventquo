import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import type { StaffMember } from "./StaffMemberDialog";

export interface StaffShift {
  id: string;
  org_id: string;
  staff_member_id: string;
  shift_date: string;
  start_time: string | null;
  end_time: string | null;
  title: string | null;
  notes: string | null;
  color: string | null;
  trip_id: string | null;
  block_id: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orgId: string;
  members: StaffMember[];
  trips: { id: string; name: string }[];
  shift?: Partial<StaffShift> | null;
  onSaved: () => void;
}

const StaffShiftDialog = ({ open, onOpenChange, orgId, members, trips, shift, onSaved }: Props) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    staff_member_id: "",
    shift_date: "",
    start_time: "09:00",
    end_time: "17:00",
    title: "",
    notes: "",
    trip_id: "",
    location: "",
  });

  useEffect(() => {
    if (open) {
      setForm({
        staff_member_id: shift?.staff_member_id || members[0]?.id || "",
        shift_date: shift?.shift_date || new Date().toISOString().slice(0, 10),
        start_time: shift?.start_time?.slice(0, 5) || "09:00",
        end_time: shift?.end_time?.slice(0, 5) || "17:00",
        title: shift?.title || "",
        notes: shift?.notes || "",
        trip_id: shift?.trip_id || "",
        location: (shift as any)?.location || "",
      });
    }
  }, [open, shift, members]);

  const save = async () => {
    if (!form.staff_member_id || !form.shift_date) return;
    setSaving(true);
    const payload = {
      org_id: orgId,
      staff_member_id: form.staff_member_id,
      shift_date: form.shift_date,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      title: form.title.trim() || null,
      notes: form.notes.trim() || null,
      trip_id: form.trip_id || null,
      location: form.location.trim() || null,
    };
    const sb: any = supabase;
    const res = shift?.id
      ? await sb.from("staff_shifts").update(payload).eq("id", shift.id)
      : await sb.from("staff_shifts").insert(payload);
    setSaving(false);
    if (res.error) { toast.error(res.error.message); return; }
    toast.success(shift?.id ? "Shift updated" : "Shift added");
    onOpenChange(false);
    onSaved();
  };

  const del = async () => {
    if (!shift?.id || !window.confirm("Delete this shift?")) return;
    const sb: any = supabase;
    await sb.from("staff_shifts").delete().eq("id", shift.id);
    toast.success("Shift deleted");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{shift?.id ? "Edit shift" : "New shift"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Staff member *</Label>
            <Select value={form.staff_member_id} onValueChange={v => setForm({ ...form, staff_member_id: v })}>
              <SelectTrigger><SelectValue placeholder="Select staff" /></SelectTrigger>
              <SelectContent>
                {members.map(m => (
                  <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <Label>Date</Label>
              <Input type="date" value={form.shift_date} onChange={e => setForm({ ...form, shift_date: e.target.value })} />
            </div>
            <div>
              <Label>Start</Label>
              <Input type="time" value={form.start_time} onChange={e => setForm({ ...form, start_time: e.target.value })} />
            </div>
            <div>
              <Label>End</Label>
              <Input type="time" value={form.end_time} onChange={e => setForm({ ...form, end_time: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Title / role</Label>
            <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Setup, Load-in" />
          </div>
          <div>
            <Label>Location</Label>
            <Input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Grand Ballroom, 123 Main St" />
          </div>
          <div>
            <Label>Attach event (optional)</Label>
            <Select value={form.trip_id || "__none"} onValueChange={v => setForm({ ...form, trip_id: v === "__none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="No event" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">No event</SelectItem>
                {trips.map(t => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <DialogFooter className="justify-between sm:justify-between">
          <div>
            {shift?.id && (
              <Button variant="ghost" size="sm" onClick={del} className="text-destructive hover:text-destructive">
                <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving || !form.staff_member_id}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default StaffShiftDialog;
