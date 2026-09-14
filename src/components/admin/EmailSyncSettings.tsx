import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Mail, MailPlus, Trash2, RefreshCw, CheckCircle2, Eye, Loader2, Send, Inbox, MousePointerClick, MailOpen, Users, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface ConnectedAccount {
  id: string;
  account_id: string;
  provider_name: string;
  email_address: string | null;
  display_name: string | null;
  is_active: boolean;
  last_sync_at: string | null;
  last_sent_pull_at: string | null;
  created_at: string;
  share_with_org?: boolean;
  needs_reauth?: boolean | null;
  sync_error?: string | null;
  sync_error_at?: string | null;
}

interface EmailStats {
  total_sent: number;
  total_received: number;
  total_opens: number;
  total_clicks: number;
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

const EmailSyncSettings = () => {
  const { user } = useAuth();
  const { orgId } = useOrgId();
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<"unknown" | "checking" | "active" | "inactive">("unknown");
  const [registeringWebhook, setRegisteringWebhook] = useState(false);
  const [syncingSentId, setSyncingSentId] = useState<string | null>(null);
  const [backfillingId, setBackfillingId] = useState<string | null>(null);
  const [stats, setStats] = useState<EmailStats>({ total_sent: 0, total_received: 0, total_opens: 0, total_clicks: 0 });

  const fetchAccounts = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("connected_email_accounts")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Fetch accounts error:", error);
    } else {
      setAccounts((data as ConnectedAccount[]) || []);
    }
    setLoading(false);
  };

  const fetchStats = async () => {
    if (!user) return;
    // Get email stats for this user
    const { data: sent } = await supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("direction", "outbound");

    const { data: received } = await supabase
      .from("emails")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("direction", "inbound");

    const { data: openData } = await supabase
      .from("emails")
      .select("opens_count")
      .eq("user_id", user.id)
      .eq("direction", "outbound")
      .gt("opens_count", 0);

    const { data: clickData } = await supabase
      .from("emails")
      .select("clicks_count")
      .eq("user_id", user.id)
      .eq("direction", "outbound")
      .gt("clicks_count", 0);

    const totalOpens = (openData || []).reduce((sum, e) => sum + (e.opens_count || 0), 0);
    const totalClicks = (clickData || []).reduce((sum, e) => sum + (e.clicks_count || 0), 0);

    setStats({
      total_sent: (sent as any)?.length ?? 0,
      total_received: (received as any)?.length ?? 0,
      total_opens: totalOpens,
      total_clicks: totalClicks,
    });
  };

  useEffect(() => {
    fetchAccounts();
    fetchStats();

    // Listen for OAuth callback messages
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "email-oauth-success") {
        toast.success("Email account connected successfully!");
        fetchAccounts();
        setConnecting(false);
      } else if (event.data?.type === "email-oauth-error") {
        toast.error(event.data.message || "Failed to connect email account");
        setConnecting(false);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [user]);

  const connectInbox = async (provider: "google" | "microsoft" | "icloud" | "imap") => {
    try {
      setConnecting(true);
      const { data, error } = await supabase.functions.invoke("email-oauth-start", {
        body: { provider, return_origin: window.location.origin },
      });

      if (error) {
        throw new Error(await getFunctionErrorMessage(error, "Failed to start email connection"));
      }
      if (!data?.auth_url) throw new Error("No auth URL returned");

      // Open OAuth in popup
      const popup = window.open(data.auth_url, "email-oauth", "width=600,height=700,scrollbars=yes");
      if (!popup) {
        toast.error("Popup blocked. Please allow popups for this site.");
        setConnecting(false);
        return;
      }

      // Poll for popup close
      const pollTimer = setInterval(() => {
        if (popup.closed) {
          clearInterval(pollTimer);
          setTimeout(() => {
            setConnecting(false);
            fetchAccounts();
          }, 1000);
        }
      }, 500);
    } catch (err) {
      console.error("Connect inbox error:", err);
      toast.error(err instanceof Error ? err.message : "Failed to start email connection");
      setConnecting(false);
    }
  };

  const disconnectAccount = async (accountId: string) => {
    try {
      const { error } = await supabase
        .from("connected_email_accounts")
        .update({ is_active: false })
        .eq("id", accountId);

      if (error) throw error;
      toast.success("Email account disconnected");
      fetchAccounts();
    } catch (err) {
      console.error("Disconnect error:", err);
      toast.error("Failed to disconnect account");
    }
  };

  const toggleShareWithOrg = async (accountId: string, currentValue: boolean) => {
    const { error } = await supabase
      .from("connected_email_accounts")
      .update({ share_with_org: !currentValue } as any)
      .eq("id", accountId);

    if (error) {
      toast.error("Failed to update sharing setting");
    } else {
      toast.success(!currentValue ? "Emails shared with team" : "Emails set to private");
      fetchAccounts();
    }
  };

  const syncSentMailNow = async (accountId: string) => {
    setSyncingSentId(accountId);
    try {
      const { data, error } = await supabase.functions.invoke("pull-sent-mail", {
        body: { account_id: accountId },
      });
      if (error) throw error;
      const summary = (data as any)?.summary?.[0];
      const inserted = summary?.inserted ?? 0;
      toast.success(
        inserted > 0
          ? `Synced ${inserted} sent ${inserted === 1 ? "email" : "emails"}`
          : "Sent mail is up to date",
      );
      fetchAccounts();
      fetchStats();
    } catch (err) {
      console.error("Sync sent mail error:", err);
      toast.error("Failed to sync sent mail");
    } finally {
      setSyncingSentId(null);
    }
  };

  const backfillAllMail = async (accountId: string) => {
    if (!confirm("Backfill all emails from the last 12 months? This may take a few minutes. Messages matching existing contacts will appear in their communications timeline by date.")) return;
    setBackfillingId(accountId);
    const toastId = toast.loading("Backfilling all communications…");
    try {
      const { data, error } = await supabase.functions.invoke("sync-inbox-full", {
        body: { account_id: accountId, days: 365 },
      });
      if (error) throw error;
      const summary = (data as any)?.summary?.[0];
      const inserted = summary?.inserted ?? 0;
      const duplicates = summary?.duplicates ?? 0;
      toast.success(
        `Backfill complete — ${inserted} new email${inserted === 1 ? "" : "s"} imported${duplicates ? `, ${duplicates} already existed` : ""}.`,
        { id: toastId },
      );
      fetchAccounts();
      fetchStats();
    } catch (err: any) {
      console.error("Backfill error:", err);
      toast.error(`Backfill failed: ${err?.message || "Unknown error"}`, { id: toastId });
    } finally {
      setBackfillingId(null);
    }
  };

  const activeAccounts = accounts.filter((a) => a.is_active);

  const checkWebhookStatus = async () => {
    setWebhookStatus("checking");
    try {
      const { data, error } = await supabase.functions.invoke("setup-email-webhook", {
        body: { action: "status" },
      });
      if (error) throw error;
      setWebhookStatus(data?.webhook_configured ? "active" : "inactive");
    } catch {
      setWebhookStatus("inactive");
    }
  };

  const registerWebhook = async () => {
    setRegisteringWebhook(true);
    try {
      const { data, error } = await supabase.functions.invoke("setup-email-webhook", {
        body: { action: "register" },
      });
      if (error) throw error;
      toast.success("Email tracking webhook registered successfully!");
      setWebhookStatus("active");
    } catch (err) {
      console.error("Register webhook error:", err);
      toast.error("Failed to register tracking webhook");
    } finally {
      setRegisteringWebhook(false);
    }
  };

  useEffect(() => {
    if (activeAccounts.length > 0) {
      checkWebhookStatus();
    }
  }, [activeAccounts.length]);

  const STAT_CARDS = [
    { label: "Sent", value: stats.total_sent, icon: Send, accent: "var(--icon-sky)" },
    { label: "Received", value: stats.total_received, icon: Inbox, accent: "var(--icon-lavender)" },
    { label: "Opens", value: stats.total_opens, icon: MailOpen, accent: "var(--icon-sage)" },
    { label: "Clicks", value: stats.total_clicks, icon: MousePointerClick, accent: "var(--icon-champagne)" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Email Sync</h2>
        <p className="text-sm text-muted-foreground">
          Connect your inbox to send and receive emails directly within EventQuo.
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {STAT_CARDS.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-md flex items-center justify-center" style={{ backgroundColor: `hsl(${s.accent} / 0.15)` }}>
                  <Icon className="w-3.5 h-3.5" style={{ color: `hsl(${s.accent})` }} />
                </div>
              </div>
              <p className="text-2xl font-bold text-foreground">{s.value.toLocaleString()}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </div>
          );
        })}
      </div>
      {activeAccounts.length === 0 && (
        <p className="text-xs text-muted-foreground">Connect an inbox to start tracking email stats.</p>
      )}

        {/* Connect Inbox Buttons */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <MailPlus className="h-4 w-4" />
              Connect Inbox
            </CardTitle>
            <CardDescription>
              Link Gmail, Outlook, iCloud, or another webmail inbox to sync emails with your CRM contacts.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => connectInbox("google")}
                disabled={connecting}
                variant="outline"
                className="gap-2"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
                Connect Gmail
              </Button>

              <Button
                onClick={() => connectInbox("microsoft")}
                disabled={connecting}
                variant="outline"
                className="gap-2"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                  <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
                  <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
                  <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
                </svg>
                Connect Outlook
              </Button>

              <Button
                onClick={() => connectInbox("icloud")}
                disabled={connecting}
                variant="outline"
                className="gap-2"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <path d="M18.5 10.5c-.17 0-.34.01-.5.04C17.58 7.55 15.03 5.5 12 5.5c-2.42 0-4.53 1.28-5.72 3.19C3.86 9.01 2 11.07 2 13.5 2 16.08 4.02 18 6.5 18h12c2.21 0 4-1.79 4-4s-1.79-3.5-4-3.5z" fill="#A2AAAD"/>
                </svg>
                Connect iCloud
              </Button>

              <Button
                variant="outline"
                onClick={() => connectInbox("imap")}
                disabled={connecting}
                className="gap-2"
              >
                <Mail className="h-4 w-4" />
                Other webmail / IMAP
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Use Other webmail for Yahoo, Zoho, AOL, GoDaddy, private-domain email, and other IMAP accounts.
            </p>
            {connecting && (
              <p className="text-sm text-muted-foreground mt-3 flex items-center gap-2">
                <RefreshCw className="h-3 w-3 animate-spin" />
                Connecting... Complete the sign-in in the popup window.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Connected Accounts */}
        {!loading && activeAccounts.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Connected Accounts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {activeAccounts.map((account) => (
                <div
                  key={account.id}
                  className="rounded-lg border border-border p-3 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                       <div className={`flex h-9 w-9 items-center justify-center rounded-md ${account.provider_name === 'google' || account.provider_name === 'gmail' ? 'bg-icon-bpurple/10 text-icon-bpurple' : account.provider_name === 'microsoft' ? 'bg-blue-500/10 text-blue-600' : 'bg-primary/10 text-primary'}`}>
                        <Mail className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">
                            {account.email_address || account.display_name || account.account_id}
                          </p>
                          <Badge
                            variant="secondary"
                            className={`text-xs capitalize ${account.provider_name === 'google' || account.provider_name === 'gmail' ? 'bg-icon-bpurple/10 text-icon-bpurple border-icon-bpurple/20' : ''}`}
                          >
                            {account.provider_name}
                          </Badge>
                          {account.needs_reauth ? (
                            <Badge variant="destructive" className="text-xs gap-1">
                              <AlertTriangle className="h-3 w-3" />
                              Reconnect needed
                            </Badge>
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                          )}
                        </div>
                        {account.needs_reauth && (
                          <p className="text-xs text-destructive">
                            Syncing stopped{account.sync_error_at ? ` on ${new Date(account.sync_error_at).toLocaleString()}` : ""}. {account.sync_error || "This mailbox needs to be reconnected."}
                          </p>
                        )}
                        {!account.needs_reauth && account.last_sync_at && (
                          <p className="text-xs text-muted-foreground">
                            Last synced: {new Date(account.last_sync_at).toLocaleString()}
                          </p>
                        )}
                        {account.last_sent_pull_at && (
                          <p className="text-xs text-muted-foreground">
                            Sent mail synced: {new Date(account.last_sent_pull_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => syncSentMailNow(account.id)}
                        disabled={syncingSentId === account.id}
                        className="gap-1.5"
                        title="Pull recently sent emails from this account"
                      >
                        {syncingSentId === account.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">Sync sent mail</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => backfillAllMail(account.id)}
                        disabled={backfillingId === account.id}
                        className="gap-1.5"
                        title="Backfill all past emails — matched messages will appear in each contact's communications timeline"
                      >
                        {backfillingId === account.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Inbox className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">Backfill all</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => disconnectAccount(account.id)}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Share with org toggle */}
                  <div className="flex items-center justify-between border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="text-sm text-muted-foreground">Share emails with team members</span>
                    </div>
                    <Switch
                      checked={!!account.share_with_org}
                      onCheckedChange={() => toggleShareWithOrg(account.id, !!account.share_with_org)}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Email Tracking Setup */}
        {!loading && activeAccounts.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Eye className="h-4 w-4" />
                Email Tracking
              </CardTitle>
              <CardDescription>
                Track when recipients open your emails and click links. This requires a webhook to be registered with your email provider.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {webhookStatus === "checking" ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Checking tracking status…
                </div>
              ) : webhookStatus === "active" ? (
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  <span className="text-foreground font-medium">Tracking is active</span>
                  <span className="text-muted-foreground">— Open and click events are being recorded.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Email tracking is not yet configured. Click below to enable open and click tracking for all emails sent through your connected inbox.
                  </p>
                  <Button
                    onClick={registerWebhook}
                    disabled={registeringWebhook}
                    size="sm"
                    className="gap-2"
                  >
                    {registeringWebhook ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    Enable Email Tracking
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
    </div>
  );
};

export default EmailSyncSettings;
