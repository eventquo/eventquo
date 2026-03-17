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
      color: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      iconColor: "text-sky-500",
    },
    {
      label: "Staff Utilization",
      value: `${stats.utilizationPercent}%`,
      sub: `${stats.totalStaff} staff`,
      icon: Users,
      color: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      iconColor: "text-emerald-500",
    },
    {
      label: "Projected Labor Cost",
      value: `$${stats.projectedLaborCost.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
      icon: DollarSign,
      color: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
      iconColor: "text-amber-500",
    },
    {
      label: "Upcoming Shifts",
      value: stats.upcomingShifts.toString(),
      icon: CalendarCheck,
      color: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
      iconColor: "text-violet-500",
    },
    {
      label: "Open Shifts",
      value: stats.openShifts.toString(),
      icon: HandHelping,
      color: stats.openShifts > 0
        ? "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
        : "bg-muted text-muted-foreground",
      iconColor: stats.openShifts > 0 ? "text-rose-500" : "text-muted-foreground",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
      {cards.map((card) => (
        <div key={card.label} className={`rounded-xl border border-border p-4 ${card.color}`}>
          <div className="flex items-center gap-2 mb-2">
            <card.icon className={`w-4 h-4 ${card.iconColor}`} />
            <span className="text-[11px] font-semibold tracking-wide uppercase opacity-70">{card.label}</span>
          </div>
          <p className="text-2xl font-bold font-sans">{card.value}</p>
          {card.sub && <p className="text-xs opacity-60 mt-0.5">{card.sub}</p>}
        </div>
      ))}
    </div>
  );
};

export default StaffStatCards;
