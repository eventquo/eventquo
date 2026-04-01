import { ClipboardList, Truck, PackageCheck, DollarSign, AlertTriangle } from "lucide-react";

interface RentalStats {
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  totalRevenue: number;
  overdueReturns: number;
}

const RentalStatCards = ({ stats }: { stats: RentalStats }) => {
  const cards = [
    {
      label: "Total Orders",
      value: stats.totalOrders.toString(),
      icon: ClipboardList,
      iconBg: "bg-icon-sky",
      iconColor: "text-primary",
    },
    {
      label: "Active",
      value: stats.activeOrders.toString(),
      sub: "confirmed / delivered",
      icon: Truck,
      iconBg: "bg-icon-sage",
      iconColor: "text-icon-mint",
    },
    {
      label: "Returned",
      value: stats.deliveredOrders.toString(),
      icon: PackageCheck,
      iconBg: "bg-icon-lavender",
      iconColor: "text-primary",
    },
    {
      label: "Revenue",
      value: `$${stats.totalRevenue.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
      icon: DollarSign,
      iconBg: "bg-icon-champagne",
      iconColor: "text-icon-taupe",
    },
    {
      label: "Overdue Returns",
      value: stats.overdueReturns.toString(),
      icon: AlertTriangle,
      iconBg: stats.overdueReturns > 0 ? "bg-icon-rose" : "bg-muted",
      iconColor: stats.overdueReturns > 0 ? "text-destructive" : "text-muted-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
      {cards.map((card) => (
        <div key={card.label} className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-2.5 mb-3">
            <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full ${card.iconBg}`}>
              <card.icon className={`w-4 h-4 ${card.iconColor}`} />
            </span>
            <span className="text-[11px] font-semibold tracking-wide uppercase text-muted-foreground">{card.label}</span>
          </div>
          <p className="text-2xl font-bold font-sans text-foreground">{card.value}</p>
          {card.sub && <p className="text-xs text-muted-foreground mt-0.5">{card.sub}</p>}
        </div>
      ))}
    </div>
  );
};

export default RentalStatCards;
