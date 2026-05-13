import { useState, useEffect } from "react";
import { DollarSign, Pencil, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface Props {
  budget: number;
  spent: number;
  paid: number;
  estimated: number;
  title?: string;
  onBudgetChange?: (newBudget: number) => Promise<void> | void;
}

const fmt = (n: number) =>
  `$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

const EventBudgetBar = ({ budget, spent, paid, estimated, title = "Event Budget", onBudgetChange }: Props) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(budget?.toString() || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => { setDraft(budget?.toString() || ""); }, [budget]);

  const safeBudget = budget > 0 ? budget : 0;
  const unpaid = Math.max(spent - paid, 0);
  const isOver = spent > safeBudget && safeBudget > 0;
  const remaining = safeBudget - spent;

  const paidPct = safeBudget > 0 ? Math.min((paid / safeBudget) * 100, 100) : 0;
  const unpaidPct = safeBudget > 0 ? Math.min((unpaid / safeBudget) * 100, 100 - paidPct) : 0;
  const overPct = isOver && safeBudget > 0 ? Math.min(((spent - safeBudget) / safeBudget) * 100, 100) : 0;

  const estPct = safeBudget > 0 ? Math.min((estimated / safeBudget) * 100, 100) : 0;
  const isEstOver = estimated > safeBudget && safeBudget > 0;
  const estOverPct = isEstOver && safeBudget > 0 ? Math.min(((estimated - safeBudget) / safeBudget) * 100, 100) : 0;
  const estRemaining = safeBudget - estimated;

  const saveBudget = async () => {
    if (!onBudgetChange) { setEditing(false); return; }
    setSaving(true);
    await onBudgetChange(parseFloat(draft) || 0);
    setSaving(false);
    setEditing(false);
  };

  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="flex items-center gap-2.5">
          <DollarSign className="w-5 h-5 text-primary" />
          <span className="text-base sm:text-lg font-semibold text-foreground">{title}</span>
        </div>
        <div className="flex items-center gap-2 text-sm sm:text-base">
          <span className="text-muted-foreground">Target:</span>
          {editing ? (
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                step="0.01"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="h-9 w-32 text-base"
                autoFocus
              />
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={saveBudget} disabled={saving}>
                <Check className="w-4 h-4 text-primary" />
              </Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setDraft(budget?.toString() || ""); setEditing(false); }}>
                <X className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <button
              onClick={() => setEditing(true)}
              className="flex items-center gap-1.5 font-semibold text-foreground hover:text-primary transition-colors"
            >
              {fmt(safeBudget)}
              <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          )}
        </div>
      </div>

      {/* Estimated bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1.5 text-sm">
          <span className="font-medium text-muted-foreground">Estimated</span>
          <span className="font-semibold text-foreground">
            {fmt(estimated)} <span className="text-muted-foreground font-normal">·</span>{" "}
            <span className={isEstOver ? "text-destructive" : "text-muted-foreground font-normal"}>
              {isEstOver ? `${fmt(-estRemaining)} over target` : `${fmt(estRemaining)} under target`}
            </span>
          </span>
        </div>
        <div className="w-full bg-muted rounded-full h-3 sm:h-4 overflow-hidden flex">
          <div className="h-full bg-accent transition-all" style={{ width: `${estPct}%` }} />
          {isEstOver && (
            <div className="h-full bg-destructive transition-all" style={{ width: `${estOverPct}%` }} />
          )}
        </div>
      </div>

      {/* Actual / Paid stacked bar */}
      <div>
        <div className="flex items-center justify-between mb-1.5 text-sm">
          <span className="font-medium text-muted-foreground">Actual</span>
          <span className="font-semibold text-foreground">
            {fmt(spent)} <span className="text-muted-foreground font-normal">of {fmt(safeBudget)}</span>
          </span>
        </div>
        <div className="w-full bg-muted rounded-full h-4 sm:h-5 overflow-hidden flex">
          <div className="h-full bg-primary transition-all" style={{ width: `${paidPct}%` }} />
          <div className="h-full bg-primary/60 transition-all" style={{ width: `${unpaidPct}%` }} />
          {isOver && (
            <div className="h-full bg-destructive transition-all" style={{ width: `${overPct}%` }} />
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center flex-wrap gap-x-6 gap-y-2 text-sm sm:text-base">
        <div className="flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-sm bg-accent" />
          <span className="text-muted-foreground">Estimated</span>
          <span className="font-semibold text-foreground">{fmt(estimated)}</span>
        </div>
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
