import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Pencil, DoorOpen, Loader2 } from "lucide-react";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { toast } from "sonner";

interface VendorRoom {
  id: string;
  vendor_id: string;
  name: string;
  width_ft: number;
  height_ft: number;
  canvas_data: any;
  sort_order: number;
}

interface Props {
  vendorId: string;
}

const VendorRoomsSection = ({ vendorId }: Props) => {
  const [rooms, setRooms] = useState<VendorRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<VendorRoom | null>(null);
  const [form, setForm] = useState({ name: "", width_ft: "40", height_ft: "30" });
  const [saving, setSaving] = useState(false);

  const fetchRooms = async () => {
    const { data } = await (supabase
      .from("vendor_rooms" as any)
      .select("*")
      .eq("vendor_id", vendorId)
      .order("sort_order") as any);
    setRooms((data as VendorRoom[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchRooms(); }, [vendorId]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", width_ft: "40", height_ft: "30" });
    setShowForm(true);
  };

  const openEdit = (room: VendorRoom) => {
    setEditing(room);
    setForm({ name: room.name, width_ft: String(room.width_ft), height_ft: String(room.height_ft) });
    setShowForm(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error("Room name is required"); return; }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      width_ft: parseFloat(form.width_ft) || 40,
      height_ft: parseFloat(form.height_ft) || 30,
    };

    if (editing) {
      await (supabase.from("vendor_rooms" as any) as any).update(payload).eq("id", editing.id);
      toast.success("Room updated");
    } else {
      await (supabase.from("vendor_rooms" as any) as any).insert({
        ...payload,
        vendor_id: vendorId,
        sort_order: rooms.length,
      });
      toast.success("Room added");
    }
    setSaving(false);
    setShowForm(false);
    fetchRooms();
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this room?")) return;
    await (supabase.from("vendor_rooms" as any) as any).delete().eq("id", id);
    toast.success("Room deleted");
    fetchRooms();
  };

  if (loading) return <p className="text-muted-foreground text-sm">Loading rooms…</p>;

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center">
            <DoorOpen className="w-3.5 h-3.5 text-indigo-600" />
          </div>
          <div>
            <p className="text-sm font-medium">Venue Rooms</p>
            <p className="text-xs text-muted-foreground">{rooms.length} room{rooms.length !== 1 ? "s" : ""} configured</p>
          </div>
        </div>
        <Button size="sm" onClick={openAdd} variant="outline" className="gap-1.5">
          <Plus className="w-3.5 h-3.5" /> Add Room
        </Button>
      </div>

      {rooms.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed p-8 text-center">
          <DoorOpen className="w-8 h-8 mx-auto text-muted-foreground/30 mb-2" />
          <p className="text-sm text-muted-foreground mb-1">No rooms configured yet.</p>
          <p className="text-xs text-muted-foreground mb-3">
            Add rooms with dimensions to use as templates in the floor plan builder.
          </p>
          <Button size="sm" onClick={openAdd} variant="outline" className="gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Add First Room
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {rooms.map((room) => (
            <div key={room.id} className="group flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3 hover:bg-muted transition-colors">
              <div>
                <p className="text-sm font-medium text-foreground">{room.name}</p>
                <p className="text-xs text-muted-foreground">
                  {room.width_ft} × {room.height_ft} ft
                </p>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => openEdit(room)} className="p-1.5 rounded-lg text-muted-foreground hover:text-accent hover:bg-accent/10 transition-colors">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => remove(room.id)} className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={(open) => { if (!open) setShowForm(false); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-serif">{editing ? "Edit Room" : "Add Room"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={save} className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Room Name *</label>
              <Input placeholder="e.g. Grand Ballroom" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Width (ft)</label>
                <Input type="number" min="10" max="500" value={form.width_ft} onChange={(e) => setForm({ ...form, width_ft: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Height (ft)</label>
                <Input type="number" min="10" max="500" value={form.height_ft} onChange={(e) => setForm({ ...form, height_ft: e.target.value })} />
              </div>
            </div>
            <Button type="submit" disabled={saving} className="w-full">
              {saving ? "Saving…" : editing ? "Save Changes" : "Add Room"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default VendorRoomsSection;
