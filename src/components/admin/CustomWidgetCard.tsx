import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "react-router-dom";
import { Users, CalendarCheck, Building2, CreditCard, Hash, ArrowRight } from "lucide-react";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";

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

interface CustomWidgetCardProps {
  widget: NonNullable<DashboardCardLayout["widget"]>;
}

const CustomWidgetCard = ({ widget }: CustomWidgetCardProps) => {
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCount = async () => {
      setLoading(true);
      try {
        if (widget.type === "saved_filter" && widget.filterId) {
          // Get the saved filter, apply it, and count
          const { data: filter } = await supabase
            .from("saved_filters")
            .select("filters, section")
            .eq("id", widget.filterId)
            .maybeSingle();

          if (!filter) { setCount(0); setLoading(false); return; }

          const section = (filter as any).section as string;
          const filters = (filter as any).filters as Record<string, any>;
          const tableName = section === "contacts" ? "clients" : section === "events" ? "trips" : "vendors";

          let query = supabase.from(tableName as any).select("id", { count: "exact", head: true });

          // Apply basic filters
          for (const [key, value] of Object.entries(filters)) {
            if (!value || value === "" || (Array.isArray(value) && value.length === 0)) continue;
            if (typeof value === "string") {
              if (key.includes("date")) {
                // Skip complex date filters for count
              } else {
                query = query.ilike(key, `%${value}%`);
              }
            } else if (Array.isArray(value)) {
              query = query.in(key, value);
            }
          }

          const { count: resultCount } = await query;
          setCount(resultCount || 0);
        } else if (widget.type === "manual" && widget.table) {
          let query = supabase.from(widget.table as any).select("id", { count: "exact", head: true });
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
  }, [widget]);

  const IconComp = ICON_MAP[widget.icon || "default"] || ICON_MAP.default;
  const linkTo = widget.table ? TABLE_LINK_MAP[widget.table] || "/admin" : "/admin";

  return (
    <Link to={linkTo} className="rounded-xl border bg-card p-5 hover:shadow-md transition-shadow group block">
      <div className="flex items-center justify-between mb-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <IconComp className="w-5 h-5 text-primary transition-all group-hover:fill-current" />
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
