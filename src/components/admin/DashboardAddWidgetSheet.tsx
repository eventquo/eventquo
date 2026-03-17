import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Plus } from "lucide-react";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddCustomWidget: (widget: DashboardCardLayout["widget"]) => void;
}

const DashboardAddWidgetSheet = ({ open, onOpenChange, onAddCustomWidget }: Props) => {
  const { user } = useAuth();
  const [widgetType, setWidgetType] = useState<"saved_filter" | "manual">("manual");
  const [widgetLabel, setWidgetLabel] = useState("");
  const [widgetTable, setWidgetTable] = useState("clients");
  const [widgetStatus, setWidgetStatus] = useState("all");
  const [widgetIcon, setWidgetIcon] = useState("users");
  const [widgetFilterId, setWidgetFilterId] = useState("");
  const [savedFilters, setSavedFilters] = useState<{ id: string; name: string; section: string }[]>([]);

  useEffect(() => {
    if (!open || !user) return;
    (async () => {
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("org_id")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      if (!roleData?.org_id) return;
      const { data } = await supabase
        .from("saved_filters")
        .select("id, name, section")
        .eq("org_id", roleData.org_id)
        .in("section", ["contacts", "events", "vendors"])
        .order("name");
      setSavedFilters((data as any[]) || []);
    })();
  }, [open, user]);

  const handleAdd = () => {
    if (!widgetLabel.trim()) return;
    if (widgetType === "saved_filter") {
      const filter = savedFilters.find(f => f.id === widgetFilterId);
      onAddCustomWidget({
        type: "saved_filter",
        label: widgetLabel.trim(),
        filterId: widgetFilterId,
        filterSection: filter?.section,
        icon: widgetIcon,
      });
    } else {
      onAddCustomWidget({
        type: "manual",
        label: widgetLabel.trim(),
        table: widgetTable,
        statusFilter: widgetStatus,
        icon: widgetIcon,
      });
    }
    onOpenChange(false);
    setWidgetLabel("");
  };

  const statusOptions: Record<string, { value: string; label: string }[]> = {
    clients: [
      { value: "all", label: "All" },
      { value: "lead", label: "Lead" },
      { value: "booked", label: "Booked" },
      { value: "current", label: "Current" },
    ],
    trips: [
      { value: "all", label: "All" },
      { value: "inquiry", label: "Inquiry" },
      { value: "booking", label: "Booking" },
      { value: "booked", label: "Booked" },
      { value: "complete", label: "Complete" },
    ],
    vendors: [{ value: "all", label: "All" }],
    payments: [
      { value: "all", label: "All" },
      { value: "pending", label: "Pending" },
      { value: "paid", label: "Paid" },
    ],
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Add Widget</SheetTitle>
        </SheetHeader>

        <div className="space-y-4 mt-6">
          <div className="flex gap-2">
            <button
              onClick={() => setWidgetType("manual")}
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                widgetType === "manual" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              Manual Count
            </button>
            <button
              onClick={() => setWidgetType("saved_filter")}
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                widgetType === "saved_filter" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              Saved Filter
            </button>
          </div>

          <Input
            placeholder="Widget label (e.g. Hot Leads)"
            value={widgetLabel}
            onChange={(e) => setWidgetLabel(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Icon</label>
              <Select value={widgetIcon} onValueChange={setWidgetIcon}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="users">Contacts</SelectItem>
                  <SelectItem value="events">Events</SelectItem>
                  <SelectItem value="vendors">Vendors</SelectItem>
                  <SelectItem value="payments">Payments</SelectItem>
                  <SelectItem value="default">Generic</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {widgetType === "manual" ? (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Table</label>
                <Select value={widgetTable} onValueChange={(v) => { setWidgetTable(v); setWidgetStatus("all"); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="clients">Contacts</SelectItem>
                    <SelectItem value="trips">Events</SelectItem>
                    <SelectItem value="vendors">Vendors</SelectItem>
                    <SelectItem value="payments">Payments</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Saved Filter</label>
                <Select value={widgetFilterId} onValueChange={setWidgetFilterId}>
                  <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
                  <SelectContent>
                    {savedFilters.map(f => (
                      <SelectItem key={f.id} value={f.id}>{f.name} ({f.section})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {widgetType === "manual" && statusOptions[widgetTable] && statusOptions[widgetTable].length > 1 && (
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Status Filter</label>
              <Select value={widgetStatus} onValueChange={setWidgetStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {statusOptions[widgetTable].map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <Button onClick={handleAdd} disabled={!widgetLabel.trim()} className="w-full gap-2">
            <Plus className="w-4 h-4" /> Add Widget
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default DashboardAddWidgetSheet;
