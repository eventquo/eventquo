import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { EVENT_STATUSES } from "@/components/admin/EventStatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import {
  Plus, Users, CalendarCheck, Building2, CreditCard, Hash, Star, Heart, TrendingUp,
  Zap, Target, Award, Flag, Flame, Bookmark, Clock, CheckCircle, AlertCircle,
  BarChart3, PieChart, Activity, ShoppingCart, Package, Globe, MapPin, Phone,
  Mail, Send, FileText, FolderOpen, Briefcase, Gift, Sparkles, UserCheck, Shield,
} from "lucide-react";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";

// Extended icon map with previews
export const WIDGET_ICON_OPTIONS = [
  { value: "users", label: "Contacts", Icon: Users },
  { value: "events", label: "Events", Icon: CalendarCheck },
  { value: "vendors", label: "Companies", Icon: Building2 },
  { value: "payments", label: "Payments", Icon: CreditCard },
  { value: "star", label: "Star", Icon: Star },
  { value: "heart", label: "Heart", Icon: Heart },
  { value: "trending", label: "Trending", Icon: TrendingUp },
  { value: "zap", label: "Zap", Icon: Zap },
  { value: "target", label: "Target", Icon: Target },
  { value: "award", label: "Award", Icon: Award },
  { value: "flag", label: "Flag", Icon: Flag },
  { value: "flame", label: "Flame", Icon: Flame },
  { value: "bookmark", label: "Bookmark", Icon: Bookmark },
  { value: "clock", label: "Clock", Icon: Clock },
  { value: "check", label: "Check", Icon: CheckCircle },
  { value: "alert", label: "Alert", Icon: AlertCircle },
  { value: "bar-chart", label: "Bar Chart", Icon: BarChart3 },
  { value: "pie-chart", label: "Pie Chart", Icon: PieChart },
  { value: "activity", label: "Activity", Icon: Activity },
  { value: "cart", label: "Cart", Icon: ShoppingCart },
  { value: "package", label: "Package", Icon: Package },
  { value: "globe", label: "Globe", Icon: Globe },
  { value: "map-pin", label: "Location", Icon: MapPin },
  { value: "phone", label: "Phone", Icon: Phone },
  { value: "mail", label: "Mail", Icon: Mail },
  { value: "send", label: "Send", Icon: Send },
  { value: "file", label: "File", Icon: FileText },
  { value: "folder", label: "Folder", Icon: FolderOpen },
  { value: "briefcase", label: "Briefcase", Icon: Briefcase },
  { value: "gift", label: "Gift", Icon: Gift },
  { value: "sparkles", label: "Sparkles", Icon: Sparkles },
  { value: "user-check", label: "User Check", Icon: UserCheck },
  { value: "shield", label: "Shield", Icon: Shield },
  { value: "default", label: "Generic", Icon: Hash },
];

// Color themes matching the existing stat card style
export const WIDGET_COLOR_THEMES = [
  { value: "sage", label: "Sage", iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
  { value: "champagne", label: "Champagne", iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
  { value: "sky", label: "Sky", iconBg: "bg-icon-sky", iconColor: "text-primary" },
  { value: "lavender", label: "Lavender", iconBg: "bg-icon-lavender", iconColor: "text-primary" },
  { value: "rose", label: "Rose", iconBg: "bg-icon-rose", iconColor: "text-destructive" },
  { value: "primary", label: "Primary", iconBg: "bg-primary/10", iconColor: "text-primary" },
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddCustomWidget: (widget: DashboardCardLayout["widget"]) => void;
  editingCard?: DashboardCardLayout | null;
  onUpdateCustomWidget?: (key: string, widget: DashboardCardLayout["widget"]) => void;
}

const DashboardAddWidgetSheet = ({ open, onOpenChange, onAddCustomWidget, editingCard, onUpdateCustomWidget }: Props) => {
  const { user } = useAuth();
  const [widgetType, setWidgetType] = useState<"saved_filter" | "manual">("manual");
  const [widgetLabel, setWidgetLabel] = useState("");
  const [widgetTable, setWidgetTable] = useState("clients");
  const [widgetStatus, setWidgetStatus] = useState("all");
  const [widgetIcon, setWidgetIcon] = useState("users");
  const [widgetColorTheme, setWidgetColorTheme] = useState("sage");
  const [widgetFilterId, setWidgetFilterId] = useState("");
  const [savedFilters, setSavedFilters] = useState<{ id: string; name: string; section: string }[]>([]);

  const isEditMode = !!editingCard;

  // Populate form when editing
  useEffect(() => {
    if (editingCard?.widget) {
      const w = editingCard.widget;
      setWidgetType(w.type);
      setWidgetLabel(w.label);
      setWidgetIcon(w.icon || "users");
      setWidgetColorTheme(w.colorTheme || "sage");
      if (w.type === "manual") {
        setWidgetTable(w.table || "clients");
        setWidgetStatus(w.statusFilter || "all");
      } else {
        setWidgetFilterId(w.filterId || "");
      }
    } else {
      setWidgetType("manual");
      setWidgetLabel("");
      setWidgetIcon("users");
      setWidgetColorTheme("sage");
      setWidgetTable("clients");
      setWidgetStatus("all");
      setWidgetFilterId("");
    }
  }, [editingCard, open]);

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

  const handleSubmit = () => {
    if (!widgetLabel.trim()) return;
    const widget: DashboardCardLayout["widget"] = widgetType === "saved_filter"
      ? {
          type: "saved_filter",
          label: widgetLabel.trim(),
          filterId: widgetFilterId,
          filterSection: savedFilters.find(f => f.id === widgetFilterId)?.section,
          icon: widgetIcon,
          colorTheme: widgetColorTheme,
        }
      : {
          type: "manual",
          label: widgetLabel.trim(),
          table: widgetTable,
          statusFilter: widgetStatus,
          icon: widgetIcon,
          colorTheme: widgetColorTheme,
        };

    if (isEditMode && editingCard && onUpdateCustomWidget) {
      onUpdateCustomWidget(editingCard.key, widget);
    } else {
      onAddCustomWidget(widget);
    }
    onOpenChange(false);
  };

  const selectedIconOption = WIDGET_ICON_OPTIONS.find(o => o.value === widgetIcon);
  const SelectedIcon = selectedIconOption?.Icon || Hash;
  const selectedTheme = WIDGET_COLOR_THEMES.find(t => t.value === widgetColorTheme) || WIDGET_COLOR_THEMES[0];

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
    vendors: [{ value: "all", label: "All" }],
    payments: [
      { value: "all", label: "All" },
      { value: "pending", label: "Pending" },
      { value: "paid", label: "Paid" },
    ],
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{isEditMode ? "Edit Widget" : "Add Widget"}</SheetTitle>
        </SheetHeader>

        <div className="space-y-5 mt-6">
          {/* Type toggle */}
          {!isEditMode && (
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
          )}

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Widget Label</Label>
            <Input
              placeholder="Widget label (e.g. Hot Leads)"
              value={widgetLabel}
              onChange={(e) => setWidgetLabel(e.target.value)}
            />
          </div>

          {/* Live preview card */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Preview</Label>
            <div className="rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl ${selectedTheme.iconBg} flex items-center justify-center`}>
                  <SelectedIcon className={`w-5 h-5 ${selectedTheme.iconColor}`} />
                </div>
              </div>
              <p className="text-2xl font-semibold text-foreground">42</p>
              <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{widgetLabel || "Widget Label"}</p>
            </div>
          </div>

          {/* Icon picker - grid with previews */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Icon</Label>
            <div className="grid grid-cols-6 gap-1.5 max-h-48 overflow-y-auto p-1 border rounded-lg bg-muted/30">
              {WIDGET_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setWidgetIcon(opt.value)}
                  className={`flex flex-col items-center gap-1 p-2 rounded-lg transition-all text-center ${
                    widgetIcon === opt.value
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "hover:bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                  title={opt.label}
                >
                  <opt.Icon className="w-4 h-4" />
                  <span className="text-[9px] leading-tight truncate w-full">{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Color theme picker */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Color Theme</Label>
            <div className="grid grid-cols-3 gap-2">
              {WIDGET_COLOR_THEMES.map((theme) => (
                <button
                  key={theme.value}
                  onClick={() => setWidgetColorTheme(theme.value)}
                  className={`flex items-center gap-2 p-2.5 rounded-lg border transition-all ${
                    widgetColorTheme === theme.value
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border hover:border-primary/40"
                  }`}
                >
                  <div className={`w-7 h-7 rounded-lg ${theme.iconBg} flex items-center justify-center shrink-0`}>
                    <SelectedIcon className={`w-3.5 h-3.5 ${theme.iconColor}`} />
                  </div>
                  <span className="text-xs font-medium text-foreground">{theme.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Data source */}
          <div className="grid grid-cols-2 gap-2">
            {widgetType === "manual" ? (
              <>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Table</Label>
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
                {statusOptions[widgetTable] && statusOptions[widgetTable].length > 1 && (
                  <div>
                    <Label className="text-xs text-muted-foreground mb-1 block">Status Filter</Label>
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
              </>
            ) : (
              <div className="col-span-2">
                <Label className="text-xs text-muted-foreground mb-1 block">Saved Filter</Label>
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

          <Button onClick={handleSubmit} disabled={!widgetLabel.trim()} className="w-full gap-2">
            {isEditMode ? "Save Changes" : <><Plus className="w-4 h-4" /> Add Widget</>}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default DashboardAddWidgetSheet;
