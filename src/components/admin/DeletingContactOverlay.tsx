import { Loader2, Trash2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";

interface DeletingContactOverlayProps {
  open: boolean;
  current: number;
  total: number;
  label?: string;
  /** Optional title (defaults to "Deleting contact…") */
  title?: string;
}

const DeletingContactOverlay = ({
  open,
  current,
  total,
  label,
  title = "Deleting contact…",
}: DeletingContactOverlayProps) => {
  if (!open) return null;
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-background/70 backdrop-blur-sm">
      <div className="w-[90%] max-w-md rounded-2xl border border-border bg-card shadow-2xl p-6">
        <div className="flex items-center gap-3 mb-3">
          <div className="relative w-10 h-10 rounded-full bg-destructive/10 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5 text-destructive" />
            <Loader2 className="absolute inset-0 m-auto w-10 h-10 text-destructive/40 animate-spin" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-foreground truncate">{title}</h3>
            <p className="text-xs text-muted-foreground">Removing all associated data…</p>
          </div>
        </div>

        <Progress value={pct} className="h-2 mb-2" />

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="truncate pr-2">{label ?? "Working…"}</span>
          <span className="tabular-nums shrink-0">{pct}%</span>
        </div>
      </div>
    </div>
  );
};

export default DeletingContactOverlay;
