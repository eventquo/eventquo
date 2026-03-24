import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Users, CalendarCheck, Building2, CreditCard, Hash, ArrowRight } from "lucide-react";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";
import { useOrgId } from "@/hooks/useOrgId";

const ICON_MAP: Record<string, any> = {
  users: Users,
  events: CalendarCheck,
  vendors: Building2,
  payments: CreditCard,
  default: Hash,
};

const TABLE_LINK_MAP: Record<string, string> = {
  clients: "/admin/clients",
  trips: "/admin/events",
  vendors: "/admin/vendors",
  payments: "/admin/payments",
};

const SECTION_LINK_MAP: Record<string, string> = {
  contacts: "/admin/clients",
  events: "/admin/events",
  vendors: "/admin/vendors",
};

interface CustomWidgetCardProps {
  widget: NonNullable<DashboardCardLayout["widget"]>;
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
          // Get the saved filter, apply it, and count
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

          // Handle tag-based filters specially since tags are in a junction table
          const tagIds = Array.isArray(filters.tags) ? filters.tags : [];
          const remainingFilters = { ...filters };
          delete remainingFilters.tags;

          if (tagIds.length > 0 && tableName === "clients") {
            // Get client IDs that have the required tags
            const { data: taggedClients, error: tagErr } = await supabase
              .from("contact_tags")
              .select("client_id")
              .in("tag_id", tagIds);

            if (tagErr) { console.error("Widget tag query error:", tagErr); setCount(0); setLoading(false); return; }

            const clientIds = [...new Set((taggedClients || []).map(t => t.client_id))];
            if (clientIds.length === 0) { setCount(0); setLoading(false); return; }

            let query = supabase.from("clients" as any).select("id", { count: "exact", head: true })
              .eq("org_id", orgId)
              .in("id", clientIds);

            // Apply remaining filters
            for (const [key, value] of Object.entries(remainingFilters)) {
              if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;
              if (typeof value === "object" && !Array.isArray(value)) continue;
              if (typeof value === "string") {
                if (key.includes("date") || key === "search") continue;
                if (key === "status" || key === "client_type" || key === "source" || key === "category") {
                  query = query.eq(key, value);
                } else {
                  query = query.ilike(key, `%${value}%`);
                }
              } else if (Array.isArray(value)) {
                query = query.in(key, value);
              }
            }

            const { count: resultCount, error: countErr } = await query;
            if (countErr) console.error("Widget count query error:", countErr);
            setCount(resultCount ?? 0);
          } else {
            // No tag filter — standard query
            let query = supabase.from(tableName as any).select("id", { count: "exact", head: true }).eq("org_id", orgId);

            for (const [key, value] of Object.entries(remainingFilters)) {
              if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;
              if (typeof value === "object" && !Array.isArray(value)) continue;
              if (typeof value === "string") {
                if (key.includes("date") || key === "search") continue;
                if (key === "status" || key === "client_type" || key === "source" || key === "category") {
                  query = query.eq(key, value);
                } else {
                  query = query.ilike(key, `%${value}%`);
                }
              } else if (Array.isArray(value)) {
                query = query.in(key, value);
              }
            }

            const { count: resultCount, error: countErr } = await query;
            if (countErr) console.error("Widget count query error:", countErr, { tableName, filters });
            setCount(resultCount ?? 0);
          }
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
  const linkTo = widget.type === "saved_filter" && widget.filterSection
    ? SECTION_LINK_MAP[widget.filterSection] || "/admin"
    : widget.table ? TABLE_LINK_MAP[widget.table] || "/admin" : "/admin";

  return (
    <Link to={linkTo} className="rounded-xl border bg-card p-5 hover:shadow-md transition-shadow group block h-full">
      <div className="flex items-center justify-between mb-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <IconComp className="w-5 h-5 text-primary" />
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
