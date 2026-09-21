import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, MessageSquareText, X } from "lucide-react";
import type { PendingSupportChat } from "@/hooks/usePendingSupportChats";

const formatTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const SuperAdminSupportAlert = ({ pendingChats }: { pendingChats: PendingSupportChat[] }) => {
  const [minimized, setMinimized] = useState(false);
  const lastAlertKey = useRef("");
  const latest = pendingChats[0] || null;
  const alertKey = latest ? `${latest.orgId}:${latest.lastAt}` : "";

  useEffect(() => {
    if (!alertKey) {
      lastAlertKey.current = "";
      setMinimized(false);
      return;
    }

    if (alertKey !== lastAlertKey.current) {
      lastAlertKey.current = alertKey;
      setMinimized(false);
    }
  }, [alertKey]);

  const chatHref = useMemo(() => {
    if (!latest) return "/super-admin/support?tab=support";
    return `/super-admin/support?tab=support&org=${encodeURIComponent(latest.orgId)}`;
  }, [latest]);

  if (!latest) return null;

  if (minimized) {
    return (
      <Link
        to={chatHref}
        aria-label="Open pending support chat"
        className="fixed bottom-20 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-xl ring-2 ring-background transition-transform hover:scale-105 sm:bottom-6 sm:right-6"
      >
        <MessageSquareText className="h-5 w-5" />
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-background px-1 text-[10px] font-bold text-destructive ring-2 ring-destructive">
          {pendingChats.length > 9 ? "9+" : pendingChats.length}
        </span>
      </Link>
    );
  }

  return (
    <div className="fixed bottom-20 right-4 z-50 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-destructive/30 bg-background text-foreground shadow-2xl ring-1 ring-destructive/10 sm:bottom-6 sm:right-6">
      <div className="flex items-start gap-3 bg-destructive px-4 py-3 text-destructive-foreground">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Support chat waiting</p>
          <p className="text-xs text-destructive-foreground/80">
            {pendingChats.length === 1 ? "1 account needs a reply" : `${pendingChats.length} accounts need replies`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMinimized(true)}
          aria-label="Minimize support alert"
          className="rounded-full p-1 text-destructive-foreground/80 transition-colors hover:bg-destructive-foreground/15 hover:text-destructive-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3 p-4">
        <div>
          <p className="text-sm font-semibold text-foreground">{latest.orgName}</p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{latest.lastMessage}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">Last message {formatTime(latest.lastAt)}</p>
        </div>

        <Link
          to={chatHref}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <MessageSquareText className="h-4 w-4" />
          Open support chat
        </Link>
      </div>
    </div>
  );
};

export default SuperAdminSupportAlert;
