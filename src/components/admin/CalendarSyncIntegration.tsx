import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Calendar, Loader2, Trash2, RefreshCw } from "lucide-react";

interface CalendarConnection {
  id: string;
  provider: string;
  account_email: string | null;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
}

const getFunctionErrorMessage = async (error: unknown, fallback: string) => {
  const functionError = error as { message?: string; context?: Response };
  try {
    const payload = await functionError.context?.clone().json();
    if (payload?.error) return String(payload.error);
  } catch {
    // Fall back to the client error message below.
  }
  return functionError.message || fallback;
};

const CalendarSyncIntegration = () => {
  const { orgId } = useOrgId();
  const { user } = useAuth();
  const [connections, setConnections] = useState<CalendarConnection[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState<string | null>(null);

  useEffect(() => {
    if (orgId && user) fetchConnections();
  }, [orgId, user]);

  const fetchConnections = async () => {
    if (!orgId || !user) return;
    const { data } = await supabase
      .from("calendar_connections")
      .select("id, provider, account_email, is_active, last_sync_at, created_at")
      .eq("org_id", orgId)
      .eq("user_id", user.id);
    setConnections(data || []);
    setLoading(false);
  };

  const connectCalendar = async (provider: "google" | "outlook") => {
    setConnecting(provider);
    try {
      const { data, error } = await supabase.functions.invoke("calendar-oauth-start", {
        body: { provider, org_id: orgId, return_origin: window.location.origin },
      });
      if (error) {
        throw new Error(await getFunctionErrorMessage(error, `Failed to start ${provider} connection`));
      }
      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error("No auth URL returned");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to start ${provider} connection`;
      toast.error(message);
      setConnecting(null);
    }
  };

  const disconnectCalendar = async (id: string) => {
    const { error } = await supabase
      .from("calendar_connections")
      .delete()
      .eq("id", id);
    if (error) {
      toast.error("Failed to disconnect calendar");
    } else {
      toast.success("Calendar disconnected");
      fetchConnections();
    }
  };

  const googleConn = connections.find((c) => c.provider === "google");
  const outlookConn = connections.find((c) => c.provider === "outlook");

  const providers = [
    {
      key: "google" as const,
      label: "Google Calendar",
      description: "Sync busy times from your Google Calendar",
      conn: googleConn,
    },
    {
      key: "outlook" as const,
      label: "Outlook Calendar",
      description: "Sync busy times from your Outlook / Microsoft 365 calendar",
      conn: outlookConn,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Calendar Sync</h2>
        <p className="text-sm text-muted-foreground">
          Connect your calendars to automatically block booked times on your appointment pages.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground py-8 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      ) : (
        <div className="grid gap-4">
          {providers.map((p) => (
            <Card key={p.key}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                      <Calendar className="h-5 w-5 text-foreground" />
                    </div>
                    <div>
                      <CardTitle className="text-sm">{p.label}</CardTitle>
                      <CardDescription className="text-xs">{p.description}</CardDescription>
                    </div>
                  </div>
                  {p.conn && (
                    <Badge variant="outline" className="text-emerald-600 border-emerald-300 bg-emerald-50">
                      Connected
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {p.conn ? (
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">{p.conn.account_email || "Connected"}</span>
                      {p.conn.last_sync_at && (
                        <span className="ml-2 text-xs">
                          · Last synced {new Date(p.conn.last_sync_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => connectCalendar(p.key)}
                        disabled={connecting === p.key}
                      >
                        {connecting === p.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        <span className="ml-1.5">Reconnect</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => p.conn && disconnectCalendar(p.conn.id)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    onClick={() => connectCalendar(p.key)}
                    disabled={!!connecting}
                    size="sm"
                  >
                    {connecting === p.key && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />}
                    Connect {p.label}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default CalendarSyncIntegration;
