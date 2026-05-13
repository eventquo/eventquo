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

const ESTIMATED_GRADIENT = "linear-gradient(90deg, hsl(var(--vibrant-4)) 0%, hsl(var(--vibrant-1)) 100%)";
const PAID_GRADIENT = "linear-gradient(90deg, hsl(var(--action)) 0%, hsl(var(--action-glow)) 100%)";
const UNPAID_GRADIENT = "linear-gradient(90deg, hsl(var(--vibrant-3)) 0%, hsl(var(--vibrant-2)) 100%)";
const OVER_GRADIENT = "linear-gradient(90deg, hsl(var(--destructive)) 0%, hsl(var(--vibrant-2)) 100%)";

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

  // Helper: render a label inside a segment if wide enough, otherwise above
  const SegmentLabel = ({ pct, value }: { pct: number; value: number }) => {
    if (pct < 12 || value <= 0) return null;
    return (
      <span className="px-2 text-[11px] sm:text-xs font-semibold text-white drop-shadow-sm whitespace-nowrap truncate">
        {fmt(value)}
      </span>
    );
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
      <div className="mb-5">
        <div className="flex items-center justify-between mb-1.5 text-sm">
          <span className="font-medium text-muted-foreground">Estimated</span>
          <span className="font-semibold text-foreground">
            {fmt(estimated)}{" "}
            <span className={isEstOver ? "text-destructive font-semibold" : "text-muted-foreground font-normal"}>
              · {isEstOver ? `${fmt(-estRemaining)} over target` : `${fmt(estRemaining)} under target`}
            </span>
          </span>
        </div>
        <div className="w-full bg-muted rounded-full h-6 overflow-hidden flex items-center">
          <div
            className="h-full flex items-center transition-all"
            style={{ width: `${estPct}%`, background: ESTIMATED_GRADIENT }}
          >
            <SegmentLabel pct={estPct} value={estimated} />
          </div>
          {isEstOver && (
            <div
              className="h-full flex items-center transition-all"
              style={{ width: `${estOverPct}%`, background: OVER_GRADIENT }}
            >
              <SegmentLabel pct={estOverPct} value={estimated - safeBudget} />
            </div>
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
        <div className="w-full bg-muted rounded-full h-7 overflow-hidden flex items-center">
          <div
            className="h-full flex items-center transition-all"
            style={{ width: `${paidPct}%`, background: PAID_GRADIENT }}
          >
            <SegmentLabel pct={paidPct} value={paid} />
          </div>
          <div
            className="h-full flex items-center transition-all"
            style={{ width: `${unpaidPct}%`, background: UNPAID_GRADIENT }}
          >
            <SegmentLabel pct={unpaidPct} value={unpaid} />
          </div>
          {isOver && (
            <div
              className="h-full flex items-center transition-all"
              style={{ width: `${overPct}%`, background: OVER_GRADIENT }}
            >
              <SegmentLabel pct={overPct} value={spent - safeBudget} />
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center flex-wrap gap-x-6 gap-y-2 text-sm sm:text-base">
        <div className="flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-sm" style={{ background: ESTIMATED_GRADIENT }} />
          <span className="text-muted-foreground">Estimated</span>
          <span className="font-semibold text-foreground">{fmt(estimated)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-sm" style={{ background: PAID_GRADIENT }} />
          <span className="text-muted-foreground">Paid</span>
          <span className="font-semibold text-foreground">{fmt(paid)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block w-3.5 h-3.5 rounded-sm" style={{ background: UNPAID_GRADIENT }} />
          <span className="text-muted-foreground">Yet to pay</span>
          <span className="font-semibold text-foreground">{fmt(unpaid)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="inline-block w-3.5 h-3.5 rounded-sm"
            style={isOver ? { background: OVER_GRADIENT } : undefined}
          >
            {!isOver && <span className="block w-full h-full bg-muted-foreground/40 rounded-sm" />}
          </span>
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
