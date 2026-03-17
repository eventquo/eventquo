import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Eye, Trash2, Pencil, X, Check, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export interface StaffRow {
  user_id: string;
  email: string;
  name: string | null;
  position: string | null;
  hourly_rate: number | null;
  phone: string | null;
  availability_notes: string | null;
  profile_id: string | null;
  assignment_count: number;
  event_count: number;
  total_hours: number;
}

interface Props {
  members: StaffRow[];
  orgId: string;
  onRefresh: () => void;
}

const StaffRosterTable = ({ members, orgId, onRefresh }: Props) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<Partial<StaffRow>>({});

  const startEdit = (m: StaffRow) => {
    setEditingId(m.user_id);
    setEditValues({
      position: m.position || "",
      hourly_rate: m.hourly_rate ?? null,
      phone: m.phone || "",
      availability_notes: m.availability_notes || "",
    });
  };

  const saveEdit = async (m: StaffRow) => {
    const data = {
      position: editValues.position || null,
      hourly_rate: editValues.hourly_rate ?? null,
      phone: editValues.phone || null,
      availability_notes: editValues.availability_notes || null,
    };

    if (m.profile_id) {
      await (supabase.from("staff_profiles" as any) as any).update(data).eq("id", m.profile_id);
    } else {
      await (supabase.from("staff_profiles" as any) as any).insert({
        ...data,
        user_id: m.user_id,
        org_id: orgId,
      });
    }

    toast.success("Staff profile updated");
    setEditingId(null);
    onRefresh();
  };

  const removeStaffMember = async (userId: string) => {
    if (!window.confirm("Remove this staff member from your organization?")) return;
    await (supabase.from("staff_assignments" as any) as any).delete().eq("user_id", userId);
    await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "staff" as any).eq("org_id", orgId);
    await (supabase.from("staff_profiles" as any) as any).delete().eq("user_id", userId).eq("org_id", orgId);
    toast.success("Staff member removed");
    onRefresh();
  };

  if (members.length === 0) {
    return (
      <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
        <UserPlus className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground font-sans">No staff members yet.</p>
        <p className="text-xs text-muted-foreground mt-1">Invite staff from Settings → Team to get started.</p>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className="text-left px-4 py-3 font-semibold text-foreground">Name</th>
              <th className="text-left px-4 py-3 font-semibold text-foreground hidden sm:table-cell">Position</th>
              <th className="text-left px-4 py-3 font-semibold text-foreground hidden md:table-cell">Pay Rate</th>
              <th className="text-left px-4 py-3 font-semibold text-foreground hidden lg:table-cell">Phone</th>
              <th className="text-center px-4 py-3 font-semibold text-foreground">Events</th>
              <th className="text-center px-4 py-3 font-semibold text-foreground">Hours</th>
              <th className="text-right px-4 py-3 font-semibold text-foreground w-28">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.map((m) => {
              const isEditing = editingId === m.user_id;
              return (
                <tr key={m.user_id} className="group hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground truncate">{m.name || m.email}</p>
                    {m.name && <p className="text-xs text-muted-foreground truncate">{m.email}</p>}
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    {isEditing ? (
                      <Input
                        value={editValues.position || ""}
                        onChange={(e) => setEditValues({ ...editValues, position: e.target.value })}
                        placeholder="e.g. Coordinator"
                        className="h-8 text-sm w-36"
                      />
                    ) : (
                      <span className="text-muted-foreground">{m.position || "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    {isEditing ? (
                      <Input
                        type="number"
                        step="0.01"
                        value={editValues.hourly_rate ?? ""}
                        onChange={(e) => setEditValues({ ...editValues, hourly_rate: e.target.value ? parseFloat(e.target.value) : null })}
                        placeholder="$/hr"
                        className="h-8 text-sm w-24"
                      />
                    ) : (
                      <span className="text-muted-foreground font-mono text-xs">
                        {m.hourly_rate != null ? `$${m.hourly_rate.toFixed(2)}/hr` : "—"}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    {isEditing ? (
                      <Input
                        value={editValues.phone || ""}
                        onChange={(e) => setEditValues({ ...editValues, phone: e.target.value })}
                        placeholder="Phone"
                        className="h-8 text-sm w-32"
                      />
                    ) : (
                      <span className="text-muted-foreground text-xs">{m.phone || "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Badge variant="secondary" className="text-[10px]">{m.event_count}</Badge>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="font-mono text-xs text-foreground">{m.total_hours > 0 ? `${m.total_hours.toFixed(1)}h` : "—"}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {isEditing ? (
                        <>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => saveEdit(m)}>
                            <Check className="w-3.5 h-3.5 text-primary" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingId(null)}>
                            <X className="w-3.5 h-3.5 text-muted-foreground" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => startEdit(m)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Link
                            to={`/admin/staff/preview?user=${m.user_id}&name=${encodeURIComponent(m.name || m.email)}`}
                            className="inline-flex items-center justify-center h-7 w-7 rounded-md hover:bg-accent hover:text-accent-foreground transition-colors opacity-0 group-hover:opacity-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Link>
                          <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive" onClick={() => removeStaffMember(m.user_id)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StaffRosterTable;
