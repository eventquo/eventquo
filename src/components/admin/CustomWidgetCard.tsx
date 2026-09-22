import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import {
  Users, CalendarCheck, Building2, CreditCard, Hash, ArrowRight, Star, Heart,
  TrendingUp, Zap, Target, Award, Flag, Flame, Bookmark, Clock, CheckCircle,
  AlertCircle, BarChart3, PieChart, Activity, ShoppingCart, Package, Globe,
  MapPin, Phone, Mail, Send, FileText, FolderOpen, Briefcase, Gift, Sparkles,
  UserCheck, Shield,
} from "lucide-react";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";
import { useOrgId } from "@/hooks/useOrgId";

const ICON_MAP: Record<string, any> = {
  users: Users, events: CalendarCheck, vendors: Building2, payments: CreditCard,
  star: Star, heart: Heart, trending: TrendingUp, zap: Zap, target: Target,
  award: Award, flag: Flag, flame: Flame, bookmark: Bookmark, clock: Clock,
  check: CheckCircle, alert: AlertCircle, "bar-chart": BarChart3, "pie-chart": PieChart,
  activity: Activity, cart: ShoppingCart, package: Package, globe: Globe,
  "map-pin": MapPin, phone: Phone, mail: Mail, send: Send, file: FileText,
  folder: FolderOpen, briefcase: Briefcase, gift: Gift, sparkles: Sparkles,
  "user-check": UserCheck, shield: Shield, default: Hash,
};

const COLOR_THEMES: Record<string, { iconBg: string; iconColor: string }> = {
  sage: { iconBg: "bg-icon-sage", iconColor: "text-icon-mint" },
  champagne: { iconBg: "bg-icon-champagne", iconColor: "text-icon-taupe" },
  sky: { iconBg: "bg-icon-sky", iconColor: "text-primary" },
  lavender: { iconBg: "bg-icon-lavender", iconColor: "text-primary" },
  rose: { iconBg: "bg-icon-rose", iconColor: "text-destructive" },
  primary: { iconBg: "bg-primary/10", iconColor: "text-primary" },
};

const TABLE_LINK_MAP: Record<string, string> = {
  clients: "/admin/clients",
  trips: "/admin/events",
  vendors: "/admin/companies",
  payments: "/admin/payments",
};

const SECTION_LINK_MAP: Record<string, string> = {
  contacts: "/admin/clients",
  events: "/admin/events",
  vendors: "/admin/companies",
};

interface CustomWidgetCardProps {
  widget: NonNullable<DashboardCardLayout["widget"]>;
}

function resolveDatePreset(preset: string, fromStr?: string, toStr?: string): { from: string | null; to: string | null } {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const sod = startOfDay(now);
  let from: Date | null = null;
  let to: Date | null = null;

  switch (preset) {
    case "today": from = sod; to = now; break;
    case "yesterday": { const y = new Date(sod); y.setDate(y.getDate() - 1); from = y; to = sod; break; }
    case "this_week": { const d = new Date(sod); d.setDate(d.getDate() - d.getDay()); from = d; to = now; break; }
    case "last_week": { const d = new Date(sod); d.setDate(d.getDate() - d.getDay() - 7); from = d; const e = new Date(d); e.setDate(e.getDate() + 7); to = e; break; }
    case "this_month": from = new Date(now.getFullYear(), now.getMonth(), 1); to = now; break;
    case "last_month": from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 1); break;
    case "last_7_days": { const d = new Date(sod); d.setDate(d.getDate() - 7); from = d; to = now; break; }
    case "last_30_days": { const d = new Date(sod); d.setDate(d.getDate() - 30); from = d; to = now; break; }
    case "last_90_days": { const d = new Date(sod); d.setDate(d.getDate() - 90); from = d; to = now; break; }
    case "this_year": from = new Date(now.getFullYear(), 0, 1); to = now; break;
    case "custom":
      if (fromStr) from = new Date(fromStr);
      if (toStr) to = new Date(toStr + "T23:59:59");
      break;
  }

  return {
    from: from ? from.toISOString() : null,
    to: to ? to.toISOString() : null,
  };
}

const CustomWidgetCard = ({ widget }: CustomWidgetCardProps) => {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const { orgId } = useOrgId();

  useEffect(() => {
    if (!orgId) return;
    const fetchCount = async () => {
      setLoading(true);
      try {
        if (widget.type === "saved_filter" && widget.filterId) {
          const { data: filter, error: filterErr } = await supabase
            .from("saved_filters")
            .select("filters, section")
            .eq("id", widget.filterId)
            .maybeSingle();

          if (filterErr) { console.error("Widget filter fetch error:", filterErr); setCount(0); setLoading(false); return; }
          if (!filter) { console.warn("Widget: saved filter not found", widget.filterId); setCount(0); setLoading(false); return; }

          const section = filter.section as string;
          const filters = (filter.filters || {}) as Record<string, any>;
          const tableName = section === "contacts" ? "clients" : section === "events" ? "trips" : "vendors";

          // --- Resolve tag filter to IDs first ---
          const tagIds = Array.isArray(filters.tags) ? filters.tags : [];
          let tagFilteredIds: string[] | null = null;
          if (tagIds.length > 0 && tableName === "clients") {
            const { data: taggedClients, error: tagErr } = await supabase
              .from("contact_tags")
              .select("client_id")
              .in("tag_id", tagIds);
            if (tagErr) { console.error("Widget tag query error:", tagErr); setCount(0); setLoading(false); return; }
            tagFilteredIds = [...new Set((taggedClients || []).map(t => t.client_id))];
            if (tagFilteredIds.length === 0) { setCount(0); setLoading(false); return; }
          }

          // --- Build query with all filter types ---
          let query = supabase.from(tableName as any).select("id", { count: "exact", head: true }).eq("org_id", orgId);

          if (tagFilteredIds) {
            query = query.in("id", tagFilteredIds);
          }

          for (const [key, value] of Object.entries(filters)) {
            if (key === "tags" || key === "search" || key === "days_since_emailed") continue;
            if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;

            // Date-range / dynamic-date objects like { preset: "this_week" }
            if (typeof value === "object" && !Array.isArray(value) && value.preset) {
              const dateCol = key; // e.g. "created_at", "event_date", "start_date"
              const range = resolveDatePreset(value.preset, value.from, value.to);
              if (range.from) query = query.gte(dateCol, range.from);
              if (range.to) query = query.lte(dateCol, range.to);
              continue;
            }

            // Skip other complex objects we can't translate
            if (typeof value === "object" && !Array.isArray(value)) continue;

            // Boolean-ish selects stored as "true"/"false"
            if (key === "has_portal_access") {
              query = query.eq("has_portal_access", value === "true");
              continue;
            }
            if (key === "has_phone") {
              if (value === "true") query = query.neq("phone", null).neq("phone", "");
              if (value === "false") query = query.or("phone.is.null,phone.eq.");
              continue;
            }
            if (key === "is_read") {
              query = query.eq("is_read", value === "read");
              continue;
            }

            // Multi-select arrays (pipeline_stage_id, etc.)
            if (Array.isArray(value)) {
              query = query.in(key, value);
              continue;
            }

            // Simple string eq filters
            if (typeof value === "string") {
              if (key === "client_type" || key === "source" || key === "category" || key === "status" || key === "email_status") {
                query = query.eq(key, value);
              } else if (key === "name" || key === "email") {
                // Text search — use ilike on appropriate column
                if (key === "name") {
                  query = query.or(`first_name.ilike.%${value}%,last_name.ilike.%${value}%`);
                } else {
                  query = query.ilike(key, `%${value}%`);
                }
              } else if (key === "area_code") {
                // Can't do area code extraction in postgrest, skip
                continue;
              } else {
                query = query.eq(key, value);
              }
            }
          }

          const { count: resultCount, error: countErr } = await query;
          if (countErr) console.error("Widget count query error:", countErr);
          setCount(resultCount ?? 0);
        } else if (widget.type === "manual" && widget.table) {
          let query = supabase.from(widget.table as any).select("id", { count: "exact", head: true }).eq("org_id", orgId);
          if (widget.statusFilter && widget.statusFilter !== "all") {
            const statusCol = widget.table === "clients" ? "client_type" : "status";
            query = query.eq(statusCol, widget.statusFilter);
          }
          const { count: resultCount } = await query;
          setCount(resultCount || 0);
        }
      } catch (e) {
        console.error("Widget count error:", e);
        setCount(0);
      }
      setLoading(false);
    };
    fetchCount();
  }, [widget, orgId]);

  const IconComp = ICON_MAP[widget.icon || "default"] || ICON_MAP.default;
  const theme = COLOR_THEMES[widget.colorTheme || "primary"] || COLOR_THEMES.primary;
  const basePath = widget.type === "saved_filter" && widget.filterSection
    ? SECTION_LINK_MAP[widget.filterSection] || "/admin"
    : widget.table ? TABLE_LINK_MAP[widget.table] || "/admin" : "/admin";
  const linkTo = widget.type === "saved_filter" && widget.filterId
    ? `${basePath}?filter=${widget.filterId}`
    : basePath;

  return (
    <Link to={linkTo} className="rounded-xl border bg-card p-5 hover:shadow-md transition-shadow group block h-full">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl ${theme.iconBg} flex items-center justify-center`}>
          <IconComp className={`w-5 h-5 ${theme.iconColor}`} />
        </div>
        <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <p className="text-2xl font-semibold text-foreground">
        {loading ? "…" : count?.toLocaleString()}
      </p>
      <p className="text-xs tracking-widest uppercase text-muted-foreground mt-1">{widget.label}</p>
    </Link>
  );
};

export default CustomWidgetCard;
