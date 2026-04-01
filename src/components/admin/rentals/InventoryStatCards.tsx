import { Warehouse, PackageCheck, AlertTriangle, DollarSign, Layers } from "lucide-react";

interface InventoryStats {
  totalItems: number;
  totalOwned: number;
  totalOut: number;
  totalInStock: number;
  lowStockItems: number;
  totalDailyValue: number;
}

const InventoryStatCards = ({ stats }: { stats: InventoryStats }) => {
  const cards = [
    {
      label: "Unique Items",
      value: stats.totalItems.toString(),
      icon: Layers,
      iconBg: "bg-icon-sky",
      iconColor: "text-primary",
    },
    {
      label: "Total Owned",
      value: stats.totalOwned.toString(),
      icon: Warehouse,
      iconBg: "bg-icon-sage",
      iconColor: "text-icon-mint",
    },
    {
      label: "Currently Out",
      value: stats.totalOut.toString(),
      icon: PackageCheck,
      iconBg: "bg-icon-champagne",
      iconColor: "text-icon-taupe",
    },
    {
      label: "In Stock",
      value: stats.totalInStock.toString(),
      icon: PackageCheck,
      iconBg: "bg-icon-lavender",
      iconColor: "text-primary",
    },
    {
      label: "Low / Out of Stock",
      value: stats.lowStockItems.toString(),
      icon: AlertTriangle,
      iconBg: stats.lowStockItems > 0 ? "bg-icon-rose" : "bg-muted",
      iconColor: stats.lowStockItems > 0 ? "text-destructive" : "text-muted-foreground",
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
        </div>
      ))}
    </div>
  );
};

export default InventoryStatCards;
