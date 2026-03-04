import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Info, AlertTriangle, AlertCircle, X } from "lucide-react";

interface Memo {
  id: string;
  title: string;
  body: string | null;
  priority: string;
}

const PRIORITY_CONFIG: Record<string, { icon: typeof Info; bg: string; border: string; text: string; iconColor: string }> = {
  info: { icon: Info, bg: "bg-primary/5", border: "border-primary/20", text: "text-foreground", iconColor: "text-primary" },
  warning: { icon: AlertTriangle, bg: "bg-amber-500/10", border: "border-amber-500/30", text: "text-foreground", iconColor: "text-amber-500" },
  critical: { icon: AlertCircle, bg: "bg-destructive/10", border: "border-destructive/30", text: "text-foreground", iconColor: "text-destructive" },
};

const SystemMemoBanner = () => {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  useEffect(() => {
    const stored = localStorage.getItem("dismissed_memos");
    if (stored) {
      try { setDismissed(new Set(JSON.parse(stored))); } catch {}
    }

    supabase
      .from("system_memos")
      .select("id, title, body, priority")
      .eq("is_active", true)
      .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
      .order("created_at", { ascending: false })
      .then(({ data }) => setMemos((data as Memo[]) || []));
  }, []);

  const dismiss = (id: string) => {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    localStorage.setItem("dismissed_memos", JSON.stringify([...next]));
  };

  const visible = memos.filter((m) => !dismissed.has(m.id));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2 mb-6">
      {visible.map((memo) => {
        const config = PRIORITY_CONFIG[memo.priority] || PRIORITY_CONFIG.info;
        const Icon = config.icon;
        return (
          <div
            key={memo.id}
            className={`${config.bg} border ${config.border} rounded-sm px-4 py-3 flex items-start gap-3`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${config.iconColor}`} />
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-sans font-medium ${config.text}`}>{memo.title}</p>
              {memo.body && (
                <p className="text-xs text-muted-foreground mt-0.5">{memo.body}</p>
              )}
            </div>
            <button
              onClick={() => dismiss(memo.id)}
              className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default SystemMemoBanner;
