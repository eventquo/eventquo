import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { HandHelping, Plus, Trash2, Calendar, Clock, DollarSign, Users, Loader2, Share2, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";

export interface OpenShift {
  id: string;
  title: string;
  description: string | null;
  shift_date: string | null;
  start_time: string | null;
  end_time: string | null;
  hourly_rate: number | null;
  slots_available: number;
  slots_filled: number;
  status: string;
  trip_id: string | null;
  trip_name?: string;
  claims: { user_id: string; name: string; status: string }[];
}

interface Props {
  shifts: OpenShift[];
  orgId: string;
  onRefresh: () => void;
}

const OpenShiftsPanel = ({ shifts, orgId, onRefresh }: Props) => {
  const { user } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    shift_date: "",
    start_time: "",
    end_time: "",
    hourly_rate: "",
    slots_available: "1",
  });

  const createShift = async () => {
    if (!form.title.trim() || !user) return;
    setSaving(true);
    await (supabase.from("open_shifts" as any) as any).insert({
      org_id: orgId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      shift_date: form.shift_date || null,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      hourly_rate: form.hourly_rate ? parseFloat(form.hourly_rate) : null,
      slots_available: parseInt(form.slots_available) || 1,
      created_by: user.id,
    });
    toast.success("Open shift created");
    setDialogOpen(false);
    setForm({ title: "", description: "", shift_date: "", start_time: "", end_time: "", hourly_rate: "", slots_available: "1" });
    setSaving(false);
    onRefresh();
  };

  const deleteShift = async (id: string) => {
    await (supabase.from("open_shifts" as any) as any).delete().eq("id", id);
    toast.success("Shift deleted");
    onRefresh();
  };

  const openShifts = shifts.filter(s => s.status === "open");

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <HandHelping className="w-4 h-4 text-accent" /> Open Shifts
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">Shifts that staff can claim</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" className="gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Shift
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Open Shift</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 mt-2">
              <div>
                <Label>Title *</Label>
                <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Setup Crew Needed" />
              </div>
              <div>
                <Label>Description</Label>
                <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Details about the shift" />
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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Hourly Rate ($)</Label>
                  <Input type="number" step="0.01" value={form.hourly_rate} onChange={e => setForm({ ...form, hourly_rate: e.target.value })} placeholder="25.00" />
                </div>
                <div>
                  <Label>Slots Available</Label>
                  <Input type="number" min="1" value={form.slots_available} onChange={e => setForm({ ...form, slots_available: e.target.value })} />
                </div>
              </div>
              <Button onClick={createShift} disabled={saving || !form.title.trim()} className="w-full">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Shift"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {openShifts.length === 0 ? (
        <div className="border border-dashed border-border rounded-lg p-6 text-center">
          <p className="text-sm text-muted-foreground">No open shifts right now.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {openShifts.map((shift) => (
            <div key={shift.id} className="bg-card border border-border rounded-lg p-4 group">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">{shift.title}</p>
                  {shift.description && <p className="text-xs text-muted-foreground mt-0.5">{shift.description}</p>}
                  <div className="flex items-center gap-3 mt-2 flex-wrap">
                    {shift.shift_date && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(shift.shift_date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                    )}
                    {shift.start_time && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {shift.start_time.slice(0, 5)}
                        {shift.end_time && ` – ${shift.end_time.slice(0, 5)}`}
                      </span>
                    )}
                    {shift.hourly_rate != null && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <DollarSign className="w-3 h-3" />${shift.hourly_rate.toFixed(2)}/hr
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Users className="w-3 h-3" /> {shift.slots_filled}/{shift.slots_available} filled
                    </span>
                  </div>
                  {shift.claims.length > 0 && (
                    <div className="flex items-center gap-1 mt-2 flex-wrap">
                      {shift.claims.map((c) => (
                        <Badge key={c.user_id} variant={c.status === "approved" ? "default" : "secondary"} className="text-[10px]">
                          {c.name} · {c.status}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                  onClick={() => deleteShift(shift.id)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default OpenShiftsPanel;
