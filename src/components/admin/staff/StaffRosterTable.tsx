import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Trash2, Pencil, UserPlus, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { StaffMember } from "./StaffMemberDialog";

export interface StaffRow extends StaffMember {
  shift_count: number;
  total_hours: number;
}

interface Props {
  members: StaffRow[];
  onEdit: (m: StaffMember) => void;
  onRefresh: () => void;
}

const StaffRosterTable = ({ members, onEdit, onRefresh }: Props) => {
  const remove = async (m: StaffRow) => {
    if (!window.confirm(`Remove ${m.name}? Their scheduled shifts will also be deleted.`)) return;
    const sb: any = supabase;
    const { error } = await sb.from("staff_members").delete().eq("id", m.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Staff member removed");
    onRefresh();
  };

  if (members.length === 0) {
    return (
      <div className="border-2 border-dashed border-border rounded-sm p-12 text-center">
        <UserPlus className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
        <p className="text-muted-foreground font-sans">No staff members yet.</p>
        <p className="text-xs text-muted-foreground mt-1">Click "Add staff" to build your roster.</p>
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
              <th className="text-left px-4 py-3 font-semibold text-foreground hidden md:table-cell">Rate</th>
              <th className="text-left px-4 py-3 font-semibold text-foreground hidden lg:table-cell">Contact</th>
              <th className="text-center px-4 py-3 font-semibold text-foreground">Shifts</th>
              <th className="text-center px-4 py-3 font-semibold text-foreground">Hours</th>
              <th className="text-right px-4 py-3 font-semibold text-foreground w-24">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.map((m) => (
              <tr key={m.id} className="group hover:bg-muted/20 transition-colors">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate flex items-center gap-1.5">
                        {m.name}
                        {m.linked_user_id && (
                          <Badge variant="secondary" className="text-[9px] gap-0.5">
                            <UserCheck className="w-2.5 h-2.5" /> portal
                          </Badge>
                        )}
                      </p>
                      {m.email && <p className="text-xs text-muted-foreground truncate">{m.email}</p>}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 hidden sm:table-cell text-muted-foreground">{m.position || "—"}</td>
                <td className="px-4 py-3 hidden md:table-cell text-muted-foreground font-mono text-xs">
                  {m.hourly_rate != null ? `$${m.hourly_rate.toFixed(2)}/hr` : "—"}
                </td>
                <td className="px-4 py-3 hidden lg:table-cell text-muted-foreground text-xs">{m.phone || "—"}</td>
                <td className="px-4 py-3 text-center">
                  <Badge variant="secondary" className="text-[10px]">{m.shift_count}</Badge>
                </td>
                <td className="px-4 py-3 text-center font-mono text-xs text-foreground">
                  {m.total_hours > 0 ? `${m.total_hours.toFixed(1)}h` : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => onEdit(m)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive" onClick={() => remove(m)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StaffRosterTable;
