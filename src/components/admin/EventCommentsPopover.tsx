import { useEffect, useState, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, Loader2, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Comment {
  id: string;
  body: string;
  author_id: string | null;
  author_name: string | null;
  author_role: string;
  created_at: string;
}

interface Props {
  eventId: string;
  blockId?: string | null;
  tripId: string;
  orgId?: string | null;
  authorRole?: "admin" | "client" | "vendor" | "staff";
  triggerClassName?: string;
  size?: "sm" | "md";
}

export default function EventCommentsPopover({ eventId, blockId, tripId, orgId, authorRole = "admin", triggerClassName, size = "sm" }: Props) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [count, setCount] = useState<number>(0);
  const startedAt = useRef<number>(0);

  // Poll count on mount
  useEffect(() => {
    let active = true;
    (supabase.from("itinerary_event_comments" as any) as any)
      .select("id", { count: "exact", head: true })
      .eq("block_event_id", eventId)
      .then((r: any) => { if (active) setCount(r.count || 0); });
    return () => { active = false; };
  }, [eventId]);

  const load = async () => {
    setLoading(true);
    const { data } = await (supabase.from("itinerary_event_comments" as any) as any)
      .select("id, body, author_id, author_name, author_role, created_at")
      .eq("block_event_id", eventId)
      .order("created_at", { ascending: true });
    setComments((data as Comment[]) || []);
    setCount((data as any[])?.length || 0);
    setLoading(false);
  };

  useEffect(() => {
    if (open) {
      startedAt.current = Date.now();
      load();
    } else if (startedAt.current && orgId) {
      const ms = Date.now() - startedAt.current;
      startedAt.current = 0;
      if (ms > 1500) {
        (supabase.from("itinerary_activity" as any) as any).insert({
          org_id: orgId, trip_id: tripId, block_event_id: eventId, block_id: blockId,
          user_id: user?.id, actor_role: authorRole, action: "view_comments", ms_spent: ms,
        });
      }
    }
  }, [open]);

  const send = async () => {
    if (!draft.trim() || !orgId) return;
    setSending(true);
    const authorName = user?.user_metadata?.full_name || user?.email || null;
    const { error } = await (supabase.from("itinerary_event_comments" as any) as any).insert({
      org_id: orgId, trip_id: tripId, block_event_id: eventId, block_id: blockId,
      author_id: user?.id, author_role: authorRole, author_name: authorName, body: draft.trim(),
    });
    if (error) {
      toast.error(error.message);
    } else {
      setDraft("");
      await load();
      (supabase.from("itinerary_activity" as any) as any).insert({
        org_id: orgId, trip_id: tripId, block_event_id: eventId, block_id: blockId,
        user_id: user?.id, actor_role: authorRole, action: "comment_added", ms_spent: 0,
      });
    }
    setSending(false);
  };

  const remove = async (id: string) => {
    await (supabase.from("itinerary_event_comments" as any) as any).delete().eq("id", id);
    load();
  };

  const iconSize = size === "sm" ? "w-3 h-3" : "w-4 h-4";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={triggerClassName || "relative text-muted-foreground hover:text-accent transition-colors p-1 rounded-md hover:bg-accent/10"}
          title="Comments"
        >
          <MessageSquare className={iconSize} />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 text-[8px] font-bold bg-accent text-accent-foreground rounded-full min-w-[14px] h-[14px] px-1 flex items-center justify-center">
              {count}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="px-3 py-2 border-b border-border">
          <p className="text-xs font-semibold text-foreground">Comments</p>
        </div>
        <div className="max-h-64 overflow-y-auto p-3 space-y-2 bg-muted/20">
          {loading ? (
            <div className="flex justify-center py-4"><Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /></div>
          ) : comments.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">No comments yet.</p>
          ) : comments.map(c => (
            <div key={c.id} className="bg-background rounded-md p-2 border border-border/60">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-foreground">{c.author_name || c.author_role}</span>
                  <span className="text-[9px] uppercase tracking-wide text-muted-foreground/70">{c.author_role}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-[9px] text-muted-foreground/70">
                    {new Date(c.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </span>
                  {c.author_id === user?.id && (
                    <button onClick={() => remove(c.id)} className="text-muted-foreground/50 hover:text-destructive">
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs text-foreground/80 whitespace-pre-wrap leading-relaxed">{c.body}</p>
            </div>
          ))}
        </div>
        <div className="p-2 border-t border-border space-y-1.5">
          <Textarea
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder="Write a comment…"
            rows={2}
            className="text-xs resize-none"
          />
          <Button size="sm" onClick={send} disabled={!draft.trim() || sending} className="w-full h-7 text-xs">
            {sending ? <Loader2 className="w-3 h-3 animate-spin" /> : <><Send className="w-3 h-3 mr-1" /> Send</>}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
