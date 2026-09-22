import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { EVENT_STATUSES } from "@/components/admin/EventStatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ResponsiveDialog as Dialog, ResponsiveDialogContent as DialogContent, ResponsiveDialogHeader as DialogHeader, ResponsiveDialogTitle as DialogTitle } from "@/components/ui/responsive-dialog";
import { GripVertical, Eye, EyeOff, Plus, Trash2, RotateCcw, Columns2, Columns3, Columns4, Square } from "lucide-react";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";

// Built-in card labels
const BUILTIN_LABELS: Record<string, string> = {
  stat_cards: "Stat Cards",
  usage_limits: "Usage Limits",
  monthly_earnings: "Monthly Earnings",
  contact_pipeline: "Contact Types",
  upcoming_events: "Upcoming Events",
  recent_contacts: "Recent Contacts",
  quick_links: "Quick Links",
  tasks: "Tasks",
  email_activity: "Email Activity",
};

interface DashboardCustomizeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: DashboardCardLayout[];
  onMoveCard: (from: number, to: number) => void;
  onSetColSpan: (key: string, colSpan: number) => void;
  onToggleVisibility: (key: string) => void;
  onAddCustomWidget: (widget: DashboardCardLayout["widget"]) => void;
  onRemoveCard: (key: string) => void;
  onResetLayout: () => void;
}

const DashboardCustomizeDialog = ({
  open, onOpenChange, layout, onMoveCard, onSetColSpan,
  onToggleVisibility, onAddCustomWidget, onRemoveCard, onResetLayout,
}: DashboardCustomizeDialogProps) => {
  const { user } = useAuth();
  const [showAddWidget, setShowAddWidget] = useState(false);
  const [widgetType, setWidgetType] = useState<"saved_filter" | "manual">("manual");
  const [widgetLabel, setWidgetLabel] = useState("");
  const [widgetTable, setWidgetTable] = useState("clients");
  const [widgetStatus, setWidgetStatus] = useState("all");
  const [widgetIcon, setWidgetIcon] = useState("users");
  const [widgetFilterId, setWidgetFilterId] = useState("");
  const [savedFilters, setSavedFilters] = useState<{ id: string; name: string; section: string }[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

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

  const handleAddWidget = () => {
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
    setShowAddWidget(false);
    setWidgetLabel("");
  };

  const handleDragStart = (index: number) => setDragIndex(index);
  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (dragIndex !== null && dragIndex !== index) {
      onMoveCard(dragIndex, index);
      setDragIndex(index);
    }
  };
  const handleDragEnd = () => setDragIndex(null);

  const colSpanOptions = [
    { value: 1, icon: Square, label: "1 col" },
    { value: 2, icon: Columns2, label: "2 col" },
    { value: 3, icon: Columns3, label: "3 col" },
    { value: 4, icon: Columns4, label: "4 col" },
  ];

  const { orgId } = useOrgId();
  const [clientTypes, setClientTypes] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    if (!orgId) return;
    supabase
      .from("client_types")
      .select("key, label")
      .eq("org_id", orgId)
      .order("sort_order")
      .then(({ data }) => {
        setClientTypes((data || []).map((t) => ({ value: t.key, label: t.label })));
      });
  }, [orgId]);

  const statusOptions: Record<string, { value: string; label: string }[]> = {
    clients: [
      { value: "all", label: "All" },
      ...clientTypes,
    ],
    trips: [
      { value: "all", label: "All" },
      ...EVENT_STATUSES.map((s) => ({ value: s.value, label: s.label })),
    ],
    vendors: [
      { value: "all", label: "All" },
    ],
    payments: [
      { value: "all", label: "All" },
      { value: "pending", label: "Pending" },
      { value: "paid", label: "Paid" },
    ],
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg h-[100dvh] sm:h-screen flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="font-semibold text-xl">Customize Dashboard</DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {layout.map((card, index) => {
            const label = card.widget?.label || BUILTIN_LABELS[card.key] || card.key;
            const isCustom = card.key.startsWith("custom_");
            return (
              <div
                key={card.key}
                draggable
                onDragStart={() => handleDragStart(index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDragEnd={handleDragEnd}
                className={`flex items-center gap-2 p-3 rounded-lg border transition-all ${
                  dragIndex === index ? "border-primary bg-primary/5" : "border-border bg-card"
                }`}
              >
                <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab shrink-0" />
                <span className={`text-sm flex-1 ${card.visible ? "text-foreground" : "text-muted-foreground line-through"}`}>
                  {label}
                </span>

                {/* Column span controls */}
                <div className="flex items-center gap-0.5">
                  {colSpanOptions.map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => onSetColSpan(card.key, opt.value)}
                      className={`p-1 rounded transition-colors ${
                        card.colSpan === opt.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                      title={opt.label}
                    >
                      <opt.icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>

                {/* Visibility toggle */}
                <button
                  onClick={() => onToggleVisibility(card.key)}
                  className="p-1 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {card.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>

                {/* Delete (custom only) */}
                {isCustom && (
                  <button
                    onClick={() => onRemoveCard(card.key)}
                    className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Add Widget Form */}
          {showAddWidget && (
            <div className="mt-4 pt-4 border-t space-y-3">
              <p className="text-sm font-semibold text-foreground">New Custom Widget</p>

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
                      <SelectItem value="vendors">Companies</SelectItem>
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
                        <SelectItem value="vendors">Companies</SelectItem>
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

              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowAddWidget(false)} className="flex-1">
                  Cancel
                </Button>
                <Button size="sm" onClick={handleAddWidget} disabled={!widgetLabel.trim()} className="flex-1">
                  Add Widget
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t shrink-0">
          <Button variant="outline" size="sm" onClick={onResetLayout} className="gap-2">
            <RotateCcw className="w-4 h-4" /> Reset
          </Button>
          <Button size="sm" onClick={() => setShowAddWidget(true)} className="gap-2">
            <Plus className="w-4 h-4" /> Add Widget
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DashboardCustomizeDialog;
