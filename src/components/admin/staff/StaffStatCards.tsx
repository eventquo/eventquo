import { Clock, Users, DollarSign, CalendarCheck, HandHelping } from "lucide-react";

interface StaffStats {
  totalHoursScheduled: number;
  utilizationPercent: number;
  projectedLaborCost: number;
  upcomingShifts: number;
  openShifts: number;
  totalStaff: number;
}

const StaffStatCards = ({ stats }: { stats: StaffStats }) => {
  const cards = [
    {
      label: "Hours Scheduled",
      value: `${stats.totalHoursScheduled.toFixed(1)}h`,
      icon: Clock,
      iconBg: "bg-icon-sky",
      iconColor: "text-primary",
    },
    {
      label: "Staff Utilization",
      value: `${stats.utilizationPercent}%`,
      sub: `${stats.totalStaff} staff`,
      icon: Users,
      iconBg: "bg-icon-sage",
      iconColor: "text-primary",
    },
    {
      label: "Projected Labor Cost",
      value: `$${stats.projectedLaborCost.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
      icon: DollarSign,
      iconBg: "bg-icon-champagne",
      iconColor: "text-icon-taupe",
    },
    {
      label: "Upcoming Shifts",
      value: stats.upcomingShifts.toString(),
      icon: CalendarCheck,
      iconBg: "bg-icon-lavender",
      iconColor: "text-primary",
    },
    {
      label: "Open Shifts",
      value: stats.openShifts.toString(),
      icon: HandHelping,
      iconBg: stats.openShifts > 0 ? "bg-icon-rose" : "bg-muted",
      iconColor: stats.openShifts > 0 ? "text-destructive" : "text-muted-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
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

export default StaffStatCards;
