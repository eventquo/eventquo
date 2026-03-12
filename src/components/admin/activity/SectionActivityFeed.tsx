import { useState, useEffect, useMemo } from "react";
import { useOrgId } from "@/hooks/useOrgId";
import { Link } from "react-router-dom";
import { Clock, Plus, RefreshCw, ArrowUpRight, Search, Loader2, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface ActivityItem {
  id: string;
  type: "created" | "updated" | "status_changed";
  title: string;
  subtitle?: string;
  timestamp: string;
  linkTo?: string;
  badge?: { label: string; color?: string };
  actor?: string;
}

interface Props {
  section: string;
  fetchFn: (orgId: string) => Promise<ActivityItem[]>;
}

const formatTime = (ts: string) => {
  const d = new Date(ts);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const typeConfig = {
  created: { icon: Plus, label: "Created", color: "text-icon-mint", bg: "bg-icon-sage" },
  updated: { icon: RefreshCw, label: "Updated", color: "text-primary", bg: "bg-icon-sky" },
  status_changed: { icon: RefreshCw, label: "Status Changed", color: "text-icon-taupe", bg: "bg-icon-champagne" },
};

const SectionActivityFeed = ({ section, fetchFn }: Props) => {
  const { orgId } = useOrgId();
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!orgId) return;
    fetchFn(orgId).then(data => {
      setItems(data);
      setLoading(false);
    });
  }, [orgId, fetchFn]);

  const q = search.toLowerCase().trim();
  const filtered = useMemo(() => {
    if (!q) return items;
    return items.filter(i =>
      i.title.toLowerCase().includes(q) ||
      (i.subtitle && i.subtitle.toLowerCase().includes(q)) ||
      (i.badge && i.badge.label.toLowerCase().includes(q)) ||
      (i.actor && i.actor.toLowerCase().includes(q))
    );
  }, [items, q]);

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="h-full flex flex-col pt-2">
      {/* Search */}
      <div className="px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder={`Search ${section.toLowerCase()} activity…`}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 h-8 text-sm"
            />
          </div>
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            <span className="font-semibold text-foreground">{filtered.length}</span> events
          </span>
        </div>
      </div>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Clock className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-sm">{q ? "No matching activity" : `No ${section.toLowerCase()} activity yet`}</p>
          </div>
        ) : (
          <div className="divide-y">
            {filtered.map(item => {
              const cfg = typeConfig[item.type];
              const Icon = cfg.icon;
              return (
                <div key={item.id} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/50 transition-colors">
                  <div className={`mt-0.5 flex items-center justify-center w-7 h-7 rounded-full shrink-0 ${cfg.bg} ${cfg.color}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${cfg.color} border-current/20`}>
                        {cfg.label}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">{formatTime(item.timestamp)}</span>
                    </div>
                    <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                    {item.subtitle && (
                      <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                    )}
                    {item.actor && (
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5">
                        <User className="w-2.5 h-2.5" />
                        {item.actor}
                      </p>
                    )}
                    {item.linkTo && (
                      <Link
                        to={item.linkTo}
                        className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5 mt-0.5"
                      >
                        View details
                        <ArrowUpRight className="w-2.5 h-2.5" />
                      </Link>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0 mt-1">
                    {new Date(item.timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default SectionActivityFeed;
