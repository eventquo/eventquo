import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isWithinInterval, parseISO } from "date-fns";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "react-router-dom";

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-muted",
  confirmed: "bg-blue-200",
  delivered: "bg-amber-200",
  returned: "bg-emerald-200",
};

const RentalCalendarTab = () => {
  const [month, setMonth] = useState(new Date());
  const navigate = useNavigate();
  const start = startOfMonth(month);
  const end = endOfMonth(month);
  const days = eachDayOfInterval({ start, end });

  const { data: orders = [] } = useQuery({
    queryKey: ["rental-orders-calendar", format(month, "yyyy-MM")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_orders")
        .select("id, order_number, status, delivery_date, pickup_date, client:clients(first_name)")
        .not("status", "eq", "cancelled")
        .gte("pickup_date", start.toISOString())
        .lte("delivery_date", end.toISOString());
      if (error) throw error;
      return data ?? [];
    },
  });

  const getOrdersForDay = (day: Date) => {
    return orders.filter((o: any) => {
      if (!o.delivery_date) return false;
      const dStart = parseISO(o.delivery_date);
      const dEnd = o.pickup_date ? parseISO(o.pickup_date) : dStart;
      return isWithinInterval(day, { start: dStart, end: dEnd }) || isSameDay(day, dStart) || isSameDay(day, dEnd);
    });
  };

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between mb-4">
        <Button variant="ghost" size="icon" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1))}>
          <ChevronLeft className="w-4 h-4" />
        </Button>
        <h3 className="text-sm font-semibold">{format(month, "MMMM yyyy")}</h3>
        <Button variant="ghost" size="icon" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1))}>
          <ChevronRight className="w-4 h-4" />
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden">
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
          <div key={d} className="bg-muted px-2 py-1.5 text-xs font-medium text-muted-foreground text-center">{d}</div>
        ))}
        {/* Offset for start day */}
        {Array.from({ length: start.getDay() }).map((_, i) => (
          <div key={`empty-${i}`} className="bg-card min-h-[80px]" />
        ))}
        {days.map(day => {
          const dayOrders = getOrdersForDay(day);
          return (
            <div key={day.toISOString()} className="bg-card min-h-[80px] p-1.5">
              <span className="text-xs text-muted-foreground">{format(day, "d")}</span>
              <div className="mt-1 space-y-0.5">
                {dayOrders.slice(0, 3).map((o: any) => (
                  <button
                    key={o.id}
                    onClick={() => navigate(`/admin/rentals/${o.id}`)}
                    className={`w-full text-left text-[10px] px-1 py-0.5 rounded truncate ${STATUS_COLORS[o.status] || "bg-muted"}`}
                  >
                    {o.order_number}
                  </button>
                ))}
                {dayOrders.length > 3 && (
                  <span className="text-[10px] text-muted-foreground">+{dayOrders.length - 3} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RentalCalendarTab;
