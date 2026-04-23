import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Item = {
  id: string;
  entity_type: string;
  status: string;
  mapped_payload: any;
  created_at: string;
};

const ICONS: Record<string, string> = {
  imported: "✅",
  mapped: "📋",
  skipped: "⚠️",
  error: "❌",
};

export default function LiveProgressFeed({ runId }: { runId: string }) {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("migration_items")
        .select("id, entity_type, status, mapped_payload, created_at")
        .eq("run_id", runId)
        .order("created_at", { ascending: false })
        .limit(50);
      setItems((data as Item[]) || []);
    })();

    const channel = supabase
      .channel(`feed-${runId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "migration_items", filter: `run_id=eq.${runId}` },
        (payload) => {
          setItems((prev) => [payload.new as Item, ...prev].slice(0, 50));
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "migration_items", filter: `run_id=eq.${runId}` },
        (payload) => {
          setItems((prev) =>
            prev.map((it) => (it.id === (payload.new as Item).id ? (payload.new as Item) : it)),
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [runId]);

  if (items.length === 0) {
    return (
      <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
        Waiting for the extension to start sending data…
      </p>
    );
  }

  return (
    <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
      {items.map((it) => {
        const m = it.mapped_payload || {};
        const label =
          it.entity_type === "contact"
            ? `${m.first_name || ""} ${m.last_name || ""}`.trim() || m.email || "(unnamed)"
            : it.entity_type === "event"
              ? m.name || "(unnamed event)"
              : it.entity_type === "invoice"
                ? `Invoice $${m.amount ?? "?"}`
                : "(item)";
        return (
          <li
            key={it.id}
            className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-sm animate-in fade-in slide-in-from-top-1"
          >
            <span className="flex items-center gap-2 truncate">
              <span>{ICONS[it.status] || "•"}</span>
              <span className="truncate font-medium">{label}</span>
              <span className="text-xs text-muted-foreground capitalize">— {it.entity_type}</span>
            </span>
            <span className="text-xs text-muted-foreground capitalize">{it.status}</span>
          </li>
        );
      })}
    </ul>
  );
}
