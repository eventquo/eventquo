import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Helmet } from "react-helmet-async";
import { Loader2, Megaphone, AlertTriangle, Info, Bell } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Badge } from "@/components/ui/badge";

interface Memo {
  id: string;
  title: string;
  body: string | null;
  priority: string;
  created_at: string;
  expires_at: string | null;
}

const priorityConfig: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  high: { icon: AlertTriangle, color: "text-destructive", bg: "bg-destructive/10" },
  medium: { icon: Bell, color: "text-accent", bg: "bg-accent/10" },
  low: { icon: Info, color: "text-muted-foreground", bg: "bg-muted" },
};

const StaffCommunications = () => {
  const { user } = useAuth();
  const [memos, setMemos] = useState<Memo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const now = new Date().toISOString();
      const { data } = await supabase
        .from("system_memos")
        .select("*")
        .eq("is_active", true)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order("created_at", { ascending: false });
      setMemos((data || []) as Memo[]);
      setLoading(false);
    };
    fetch();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Communications | Staff Portal | EventQuo</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      <div className="mb-6">
        <h1 className="text-2xl font-serif font-medium text-foreground">Communications</h1>
        <p className="text-sm text-muted-foreground mt-1">Company announcements and memos.</p>
      </div>

      {memos.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
          <Megaphone className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground font-sans">No communications at this time.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {memos.map((memo) => {
            const config = priorityConfig[memo.priority] || priorityConfig.low;
            const Icon = config.icon;
            return (
              <div key={memo.id} className="bg-background border border-border rounded-lg p-5">
                <div className="flex items-start gap-3">
                  <div className={`w-9 h-9 rounded-full ${config.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                    <Icon className={`w-4 h-4 ${config.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">{memo.title}</h3>
                      {memo.priority === "high" && (
                        <Badge variant="destructive" className="text-[10px]">Urgent</Badge>
                      )}
                    </div>
                    {memo.body && (
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">{memo.body}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground/70 mt-2">
                      {format(parseISO(memo.created_at), "MMM d, yyyy · h:mm a")}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export default StaffCommunications;
