import { DollarSign } from "lucide-react";

interface Props {
  budget: number;
  spent: number;
  paid: number;
  title?: string;
}

const fmt = (n: number) =>
  `$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const EventBudgetBar = ({ budget, spent, paid, title = "Event Budget" }: Props) => {
  const safeBudget = budget > 0 ? budget : 0;
  const unpaid = Math.max(spent - paid, 0);
  const isOver = spent > safeBudget && safeBudget > 0;
  const remaining = safeBudget - spent;

  const paidPct = safeBudget > 0 ? Math.min((paid / safeBudget) * 100, 100) : 0;
  const unpaidPct = safeBudget > 0 ? Math.min((unpaid / safeBudget) * 100, 100 - paidPct) : 0;
  const overPct = isOver && safeBudget > 0 ? Math.min(((spent - safeBudget) / safeBudget) * 100, 100) : 0;

  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <DollarSign className="w-5 h-5 text-primary" />
          <span className="text-base sm:text-lg font-semibold text-foreground">{title}</span>
        </div>
        <div className="text-base sm:text-lg font-semibold text-foreground">
          {fmt(spent)} <span className="text-muted-foreground font-normal text-sm sm:text-base">of {fmt(safeBudget)}</span>
        </div>
      </div>

      <div className="w-full bg-muted rounded-full h-4 sm:h-5 overflow-hidden flex">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${paidPct}%` }}
        />
        <div
          className="h-full bg-primary/60 transition-all"
          style={{ width: `${unpaidPct}%` }}
        />
        {isOver && (
          <div
            className="h-full bg-destructive transition-all"
            style={{ width: `${overPct}%` }}
          />
        )}
      </div>

      <div className="mt-4 flex items-center flex-wrap gap-x-6 gap-y-2 text-sm sm:text-base">
        <div className="flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-sm bg-primary" />
          <span className="text-muted-foreground">Paid</span>
          <span className="font-semibold text-foreground">{fmt(paid)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-sm bg-primary/60" />
          <span className="text-muted-foreground">Yet to pay</span>
          <span className="font-semibold text-foreground">{fmt(unpaid)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-block w-3.5 h-3.5 rounded-sm ${isOver ? "bg-destructive" : "bg-muted-foreground/40"}`} />
          <span className="text-muted-foreground">{isOver ? "Over budget" : "Left"}</span>
          <span className={`font-semibold ${isOver ? "text-destructive" : "text-foreground"}`}>
            {fmt(remaining)}
          </span>
        </div>
      </div>
    </div>
  );
};

export default EventBudgetBar;
