import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId: string;
  onCreated: () => void;
}

const AddTripDialog = ({ open, onOpenChange, clientId, onCreated }: Props) => {
  const [form, setForm] = useState({ name: "", destination: "", start_date: "", end_date: "", package_type: "" });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await supabase.from("trips").insert({
      client_id: clientId,
      name: form.name.trim(),
      destination: form.destination.trim() || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      package_type: form.package_type || null,
      status: "draft" as any,
    });
    setSaving(false);
    setForm({ name: "", destination: "", start_date: "", end_date: "", package_type: "" });
    onOpenChange(false);
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif">New Event</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input placeholder="Event name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Location / Venue" value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">Start Date</label>
              <Input type="date" value={form.start_date} max={form.end_date || undefined} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-sans text-muted-foreground mb-1 block">End Date</label>
              <Input type="date" value={form.end_date} min={form.start_date || undefined} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
          </div>
          <Button type="submit" disabled={saving} className="w-full">
            {saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />} Create Event
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AddTripDialog;
