import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";

export interface StaffMember {
  id: string;
  org_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  position: string | null;
  hourly_rate: number | null;
  color: string;
  notes: string | null;
  is_active: boolean;
  linked_user_id: string | null;
}

const COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316",
  "#eab308", "#22c55e", "#06b6d4", "#3b82f6", "#64748b",
];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orgId: string;
  member?: StaffMember | null;
  onSaved: () => void;
}

const StaffMemberDialog = ({ open, onOpenChange, orgId, member, onSaved }: Props) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "", email: "", phone: "", position: "",
    hourly_rate: "", color: COLORS[0], notes: "",
  });

  useEffect(() => {
    if (open) {
      setForm({
        name: member?.name || "",
        email: member?.email || "",
        phone: member?.phone || "",
        position: member?.position || "",
        hourly_rate: member?.hourly_rate != null ? String(member.hourly_rate) : "",
        color: member?.color || COLORS[0],
        notes: member?.notes || "",
      });
    }
  }, [open, member]);

  const save = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    const payload = {
      org_id: orgId,
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      position: form.position.trim() || null,
      hourly_rate: form.hourly_rate ? parseFloat(form.hourly_rate) : null,
      color: form.color,
      notes: form.notes.trim() || null,
    };
    const sb: any = supabase;
    const res = member
      ? await sb.from("staff_members").update(payload).eq("id", member.id)
      : await sb.from("staff_members").insert(payload);
    setSaving(false);
    if (res.error) { toast.error(res.error.message); return; }
    toast.success(member ? "Staff member updated" : "Staff member added");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{member ? "Edit staff member" : "Add staff member"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Name *</Label>
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Email</Label>
              <Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <Label>Phone</Label>
              <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Position</Label>
              <Input value={form.position} onChange={e => setForm({ ...form, position: e.target.value })} placeholder="e.g. Coordinator" />
            </div>
            <div>
              <Label>Hourly rate ($)</Label>
              <Input type="number" step="0.01" value={form.hourly_rate} onChange={e => setForm({ ...form, hourly_rate: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2 mt-1">
              {COLORS.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm({ ...form, color: c })}
                  className={`w-7 h-7 rounded-full border-2 transition ${form.color === c ? "border-foreground scale-110" : "border-transparent"}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving || !form.name.trim()}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : (member ? "Save" : "Add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default StaffMemberDialog;
