import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Mail, Send, Eye, MousePointerClick, Loader2, X } from "lucide-react";
import EmailComposer from "./EmailComposer";

interface Email {
  id: string;
  external_message_id: string | null;
  thread_id: string | null;
  subject: string | null;
  body: string | null;
  sender: string;
  recipient: string;
  cc: string | null;
  direction: string;
  opens_count: number;
  clicks_count: number;
  last_opened_at: string | null;
  last_clicked_at: string | null;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
}

interface EmailThreadViewProps {
  clientId?: string;
  tripId?: string;
  contactEmail?: string;
}

const EmailThreadView = ({ clientId, tripId, contactEmail }: EmailThreadViewProps) => {
  const { user } = useAuth();
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [showComposer, setShowComposer] = useState(false);

  const fetchEmails = async () => {
    if (!user) return;

    let query = supabase
      .from("emails")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });

    if (clientId) {
      query = query.eq("client_id", clientId);
    }
    if (tripId) {
      query = query.eq("trip_id", tripId);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Fetch emails error:", error);
      setEmails([]);
    } else {
      let results = (data as Email[]) || [];
      // If filtering by contactEmail (no clientId/tripId), filter to emails involving that contact
      if (!clientId && !tripId && contactEmail) {
        const ce = contactEmail.toLowerCase();
        results = results.filter(e =>
          e.sender.toLowerCase().includes(ce) || e.recipient.toLowerCase().includes(ce)
        );
      }
      setEmails(results);
    }
    setLoading(false);
  };

    if (error) {
      console.error("Fetch emails error:", error);
    } else {
      setEmails((data as Email[]) || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchEmails();

    // Subscribe to realtime updates
    const channel = supabase
      .channel("emails-realtime")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "emails",
        },
        () => {
          fetchEmails();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, clientId, tripId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Mail className="h-4 w-4" />
          Emails
          {emails.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {emails.length}
            </Badge>
          )}
        </h3>
        <button
          onClick={() => setShowComposer(!showComposer)}
          className="text-xs text-primary hover:underline flex items-center gap-1"
        >
          <Send className="h-3 w-3" />
          {showComposer ? "Hide Composer" : "New Email"}
        </button>
      </div>

      {showComposer && (
        <EmailComposer
          clientId={clientId}
          tripId={tripId}
          defaultTo={contactEmail || ""}
          onSent={() => {
            fetchEmails();
            setShowComposer(false);
          }}
        />
      )}

      {emails.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center">
          <Mail className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No emails yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Connect your inbox in Settings to start syncing emails.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {emails.map((email) => (
            <EmailRow key={email.id} email={email} />
          ))}
        </div>
      )}
    </div>
  );
};

const EmailRow = ({ email }: { email: Email }) => {
  const [open, setOpen] = useState(false);
  const isOutbound = email.direction === "outbound";
  const timestamp = email.sent_at || email.received_at || email.created_at;
  const formattedDate = new Date(timestamp).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <>
      <div
        onClick={() => setOpen(true)}
        className={`rounded-lg border border-border p-3 text-sm transition-colors hover:bg-accent/30 cursor-pointer ${
          isOutbound ? "ml-4 border-l-primary/30 border-l-2" : "mr-4"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              {isOutbound ? (
                <Send className="h-3 w-3 text-primary shrink-0" />
              ) : (
                <Mail className="h-3 w-3 text-muted-foreground shrink-0" />
              )}
              <span className="font-medium truncate">
                {isOutbound ? `To: ${email.recipient}` : `From: ${email.sender}`}
              </span>
            </div>
            <p className="font-medium text-foreground truncate">{email.subject || "(no subject)"}</p>
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {stripHtml(email.body || "")}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="text-xs text-muted-foreground whitespace-nowrap">{formattedDate}</span>
            {isOutbound && <TrackingIndicators email={email} />}
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              {isOutbound ? <Send className="h-4 w-4 text-primary" /> : <Mail className="h-4 w-4" />}
              {email.subject || "(no subject)"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs border-b border-border pb-3">
              <span><strong className="text-foreground">From:</strong> {email.sender}</span>
              <span><strong className="text-foreground">To:</strong> {email.recipient}</span>
              {email.cc && <span><strong className="text-foreground">CC:</strong> {email.cc}</span>}
              <span>{formattedDate}</span>
              {isOutbound && <TrackingIndicators email={email} />}
            </div>
            <div
              className="prose prose-sm max-w-none dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: email.body || "<em>No content</em>" }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

const TrackingIndicators = ({ email }: { email: Email }) => (
  <TooltipProvider>
    <div className="flex items-center gap-1.5">
      {email.opens_count > 0 && (
        <Tooltip>
          <TooltipTrigger>
            <div className="flex items-center gap-0.5 text-green-600">
              <Eye className="h-3 w-3" />
              <span className="text-[10px] font-medium">{email.opens_count}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            Opened {email.opens_count} time{email.opens_count !== 1 ? "s" : ""}
            {email.last_opened_at && (
              <span className="block text-muted-foreground">
                Last: {new Date(email.last_opened_at).toLocaleString()}
              </span>
            )}
          </TooltipContent>
        </Tooltip>
      )}
      {email.clicks_count > 0 && (
        <Tooltip>
          <TooltipTrigger>
            <div className="flex items-center gap-0.5 text-blue-600">
              <MousePointerClick className="h-3 w-3" />
              <span className="text-[10px] font-medium">{email.clicks_count}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">
            {email.clicks_count} link click{email.clicks_count !== 1 ? "s" : ""}
            {email.last_clicked_at && (
              <span className="block text-muted-foreground">
                Last: {new Date(email.last_clicked_at).toLocaleString()}
              </span>
            )}
          </TooltipContent>
        </Tooltip>
      )}
      {email.opens_count === 0 && email.clicks_count === 0 && (
        <Tooltip>
          <TooltipTrigger>
            <div className="flex items-center text-muted-foreground/50">
              <Eye className="h-3 w-3" />
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs">Not opened yet</TooltipContent>
        </Tooltip>
      )}
    </div>
  </TooltipProvider>
);

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}

export default EmailThreadView;
