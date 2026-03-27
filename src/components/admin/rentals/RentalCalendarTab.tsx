import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isWithinInterval, parseISO } from "date-fns";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

      {/* All rentals sorted by delivery date */}
      <AllRentalsList navigate={navigate} />
    </div>
  );
};

const STATUS_BADGE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  confirmed: "bg-blue-100 text-blue-800",
  delivered: "bg-amber-100 text-amber-800",
  returned: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-destructive/10 text-destructive",
};

const AllRentalsList = ({ navigate }: { navigate: ReturnType<typeof useNavigate> }) => {
  const { data: allOrders = [], isLoading } = useQuery({
    queryKey: ["rental-orders-all-by-delivery"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rental_orders")
        .select("id, order_number, status, delivery_date, pickup_date, total, client:clients(first_name, last_name)")
        .order("delivery_date", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (isLoading) return <div className="mt-6 h-20 rounded-lg bg-muted animate-pulse" />;

  return (
    <div className="mt-6">
      <h4 className="text-sm font-semibold mb-2">All Rentals</h4>
      <div className="rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Order #</TableHead>
              <TableHead>Client</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Delivery</TableHead>
              <TableHead>Pickup</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {allOrders.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">No rental orders</TableCell></TableRow>
            ) : allOrders.map((o: any) => (
              <TableRow key={o.id} className="cursor-pointer" onClick={() => navigate(`/admin/rentals/${o.id}`)}>
                <TableCell className="font-medium">{o.order_number}</TableCell>
                <TableCell>{o.client ? `${o.client.first_name} ${o.client.last_name || ""}`.trim() : "—"}</TableCell>
                <TableCell><Badge className={STATUS_BADGE[o.status] || ""}>{o.status}</Badge></TableCell>
                <TableCell>{o.delivery_date ? format(parseISO(o.delivery_date), "MMM d, yyyy") : "—"}</TableCell>
                <TableCell>{o.pickup_date ? format(parseISO(o.pickup_date), "MMM d, yyyy") : "—"}</TableCell>
                <TableCell className="text-right">${Number(o.total).toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default RentalCalendarTab;
