import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Mail, Send, Eye, MousePointerClick, Loader2, Search, Inbox, ArrowLeft, CheckCheck, Plus } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import EmailComposer from "./EmailComposer";

interface Email {
  id: string;
  subject: string | null;
  body: string | null;
  sender: string;
  recipient: string;
  direction: string;
  opens_count: number;
  clicks_count: number;
  last_opened_at: string | null;
  last_clicked_at: string | null;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
  client_id: string | null;
  thread_id: string | null;
  is_read: boolean;
}

interface Client {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
}

const EmailInbox = () => {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const { hasConnectedInbox } = useConnectedInbox();
  const [emails, setEmails] = useState<Email[]>([]);
  const [clients, setClients] = useState<Map<string, Client>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [directionFilter, setDirectionFilter] = useState<"inbound" | "outbound">("inbound");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showComposer, setShowComposer] = useState(false);

  const fetchEmails = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from("emails")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.error("Fetch emails error:", error);
    } else {
      const emailData = (data as Email[]) || [];
      setEmails(emailData);

      const clientIds = [...new Set(emailData.map(e => e.client_id).filter(Boolean))] as string[];
      if (clientIds.length > 0) {
        const { data: clientData } = await supabase
          .from("clients")
          .select("id, first_name, last_name, email")
          .in("id", clientIds);
        if (clientData) {
          setClients(new Map(clientData.map(c => [c.id, c as Client])));
        }
      }
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchEmails();
    const channel = supabase
      .channel("inbox-realtime")
      .on("postgres_changes", { event: "*", schema: "public", table: "emails" }, () => fetchEmails())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [fetchEmails]);

  const stripHtml = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

  const q = search.toLowerCase().trim();
  const filtered = emails
    .filter(e => e.direction === directionFilter)
    .filter(e =>
      !q ||
      (e.subject && e.subject.toLowerCase().includes(q)) ||
      (e.body && stripHtml(e.body).toLowerCase().includes(q)) ||
      e.sender.toLowerCase().includes(q) ||
      e.recipient.toLowerCase().includes(q)
    );

  const unreadCount = directionFilter === "inbound"
    ? filtered.filter(e => !e.is_read).length
    : 0;

  const markAsRead = async (emailId: string) => {
    setEmails(prev => prev.map(e => e.id === emailId ? { ...e, is_read: true } : e));
    await supabase.from("emails").update({ is_read: true } as any).eq("id", emailId);
  };

  const handleSelectEmail = (email: Email) => {
    setSelectedEmail(email);
    if (!email.is_read && email.direction === "inbound") {
      markAsRead(email.id);
    }
  };

  const handleMarkSelectedAsRead = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setEmails(prev => prev.map(e => ids.includes(e.id) ? { ...e, is_read: true } : e));
    setSelectedIds(new Set());
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      await supabase.from("emails").update({ is_read: true } as any).in("id", batch);
    }
  };

  const toggleSelectAll = () => {
    const filteredIds = filtered.map(e => e.id);
    const allSelected = filteredIds.every(id => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredIds));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Clear selection when switching tabs
  useEffect(() => {
    setSelectedIds(new Set());
  }, [directionFilter]);

  const showList = !isMobile || !selectedEmail;
  const showDetail = !isMobile || !!selectedEmail;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const allFilteredSelected = filtered.length > 0 && filtered.every(e => selectedIds.has(e.id));

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-xl border bg-card">
      {/* Compose Panel */}
      {showComposer && (
        <div className="border-b p-4 bg-muted/30">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-foreground">New Email</h3>
            <Button variant="ghost" size="sm" onClick={() => setShowComposer(false)} className="h-7 text-xs">
              Cancel
            </Button>
          </div>
          <EmailComposer
            defaultTo=""
            onSent={() => {
              fetchEmails();
              setShowComposer(false);
            }}
          />
        </div>
      )}
      <div className="flex-1 flex overflow-hidden min-h-0">
      {/* Email List */}
      {showList && (
        <div className={`${isMobile ? "w-full" : "w-96"} border-r flex flex-col`}>
          <div className="px-4 py-3 border-b space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-widest uppercase text-muted-foreground flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
                  <Inbox className="w-4 h-4 text-primary" />
                </span>
                Email Inbox
                {directionFilter === "inbound" && unreadCount > 0 && (
                  <Badge variant="destructive" className="text-[10px] px-1.5 py-0 min-w-[18px] h-[18px] flex items-center justify-center">
                    {unreadCount}
                  </Badge>
                )}
              </h2>
              <div className="flex items-center gap-2">
                {hasConnectedInbox && (
                  <Button
                    variant="default"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={() => { setShowComposer(!showComposer); setSelectedEmail(null); }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Compose
                  </Button>
                )}
                <div className="flex rounded-lg border border-border overflow-hidden">
                <button
                  onClick={() => { setDirectionFilter("inbound"); setSelectedEmail(null); }}
                  className={`px-3 py-1 text-xs font-medium flex items-center gap-1 transition-colors ${
                    directionFilter === "inbound"
                      ? "bg-primary text-primary-foreground"
                      : "bg-card text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Mail className="w-3 h-3" /> Received
                </button>
                <button
                  onClick={() => { setDirectionFilter("outbound"); setSelectedEmail(null); }}
                  className={`px-3 py-1 text-xs font-medium flex items-center gap-1 transition-colors ${
                    directionFilter === "outbound"
                      ? "bg-primary text-primary-foreground"
                      : "bg-card text-muted-foreground hover:bg-muted"
                  }`}
                >
                  <Send className="w-3 h-3" /> Sent
                </button>
                </div>
              </div>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <Input
                placeholder="Search emails…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-8 text-sm"
              />
            </div>

            {/* Select all & bulk actions (inbound only) */}
            {directionFilter === "inbound" && filtered.length > 0 && (
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox
                    checked={allFilteredSelected}
                    onCheckedChange={toggleSelectAll}
                    className="h-3.5 w-3.5"
                  />
                  <span className="text-[11px] text-muted-foreground">
                    {selectedIds.size > 0 ? `${selectedIds.size} selected` : "Select all"}
                  </span>
                </label>
                {selectedIds.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] gap-1 px-2 text-muted-foreground hover:text-foreground"
                    onClick={handleMarkSelectedAsRead}
                  >
                    <CheckCheck className="w-3 h-3" />
                    Mark as read
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="flex-1 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Mail className="w-8 h-8 mb-2 opacity-40" />
                <p className="text-sm">{q ? "No emails match your search" : "No emails yet"}</p>
                {!q && <p className="text-xs mt-1">Connect your inbox in Settings to start syncing.</p>}
              </div>
            ) : (
              filtered.map((email) => {
                const isOutbound = email.direction === "outbound";
                const isUnread = !isOutbound && !email.is_read;
                const client = email.client_id ? clients.get(email.client_id) : null;
                const timestamp = email.sent_at || email.received_at || email.created_at;
                const isChecked = selectedIds.has(email.id);

                return (
                  <div
                    key={email.id}
                    className={`flex items-start gap-0 border-b hover:bg-muted/50 transition-colors ${
                      selectedEmail?.id === email.id ? "bg-muted" : ""
                    } ${isUnread ? "bg-primary/5" : ""}`}
                  >
                    {/* Checkbox for inbound */}
                    {directionFilter === "inbound" && (
                      <div className="flex items-center justify-center pl-3 pt-4 shrink-0">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={() => toggleSelect(email.id)}
                          className="h-3.5 w-3.5"
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                    )}
                    <button
                      onClick={() => handleSelectEmail(email)}
                      className="w-full text-left px-3 py-3 min-w-0"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                            )}
                            {isOutbound ? (
                              <Send className="w-3 h-3 text-primary shrink-0" />
                            ) : (
                              <Mail className="w-3 h-3 text-muted-foreground shrink-0" />
                            )}
                            <span className={`text-sm truncate ${isUnread ? "font-semibold text-foreground" : "font-medium text-foreground"}`}>
                              {isOutbound ? email.recipient : email.sender}
                            </span>
                          </div>
                          {client && (
                            <p className="text-[10px] text-primary truncate">
                              {client.first_name} {client.last_name}
                            </p>
                          )}
                          <p className={`text-sm truncate mt-0.5 ${isUnread ? "font-semibold text-foreground" : "font-medium text-foreground"}`}>
                            {email.subject || "(no subject)"}
                          </p>
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {stripHtml(email.body || "").substring(0, 80)}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                            {new Date(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </span>
                          {isOutbound && (
                            <TooltipProvider>
                              <div className="flex items-center gap-1">
                                {email.opens_count > 0 && (
                                  <Tooltip>
                                    <TooltipTrigger>
                                      <div className="flex items-center gap-0.5 text-emerald-600">
                                        <Eye className="w-3 h-3" />
                                        <span className="text-[10px] font-medium">{email.opens_count}</span>
                                      </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="left" className="text-xs">
                                      Opened {email.opens_count} time{email.opens_count !== 1 ? "s" : ""}
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                                {email.clicks_count > 0 && (
                                  <Tooltip>
                                    <TooltipTrigger>
                                      <div className="flex items-center gap-0.5 text-blue-600">
                                        <MousePointerClick className="w-3 h-3" />
                                        <span className="text-[10px] font-medium">{email.clicks_count}</span>
                                      </div>
                                    </TooltipTrigger>
                                    <TooltipContent side="left" className="text-xs">
                                      {email.clicks_count} link click{email.clicks_count !== 1 ? "s" : ""}
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </div>
                            </TooltipProvider>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Email Detail */}
      {showDetail && (
        <div className="flex-1 flex flex-col">
          {selectedEmail ? (
            <>
              <div className="px-4 py-3 border-b flex items-center gap-3">
                {isMobile && (
                  <button onClick={() => setSelectedEmail(null)} className="text-muted-foreground hover:text-foreground">
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {selectedEmail.subject || "(no subject)"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {selectedEmail.direction === "outbound"
                      ? `To: ${selectedEmail.recipient}`
                      : `From: ${selectedEmail.sender}`}
                  </p>
                </div>
                {selectedEmail.direction === "outbound" && (
                  <TooltipProvider>
                    <div className="flex items-center gap-2 shrink-0">
                      {selectedEmail.opens_count > 0 ? (
                        <Tooltip>
                          <TooltipTrigger>
                            <div className="flex items-center gap-1 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-1 rounded-md">
                              <Eye className="w-3.5 h-3.5" />
                              <span className="text-xs font-medium">Opened {selectedEmail.opens_count}x</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="text-xs">
                            {selectedEmail.last_opened_at && `Last: ${new Date(selectedEmail.last_opened_at).toLocaleString()}`}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        <div className="flex items-center gap-1 text-muted-foreground/50 px-2 py-1 rounded-md">
                          <Eye className="w-3.5 h-3.5" />
                          <span className="text-xs">Not opened</span>
                        </div>
                      )}
                      {selectedEmail.clicks_count > 0 && (
                        <Tooltip>
                          <TooltipTrigger>
                            <div className="flex items-center gap-1 text-blue-600 bg-blue-50 dark:bg-blue-950/30 px-2 py-1 rounded-md">
                              <MousePointerClick className="w-3.5 h-3.5" />
                              <span className="text-xs font-medium">{selectedEmail.clicks_count} click{selectedEmail.clicks_count !== 1 ? "s" : ""}</span>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent className="text-xs">
                            {selectedEmail.last_clicked_at && `Last: ${new Date(selectedEmail.last_clicked_at).toLocaleString()}`}
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </TooltipProvider>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4">
                  <span>{selectedEmail.direction === "outbound" ? "Sent" : "Received"}</span>
                  <span>•</span>
                  <span>{new Date(selectedEmail.sent_at || selectedEmail.received_at || selectedEmail.created_at).toLocaleString()}</span>
                  {selectedEmail.client_id && clients.has(selectedEmail.client_id) && (
                    <>
                      <span>•</span>
                      <Link to={`/admin/clients/${selectedEmail.client_id}`} className="text-primary hover:underline">
                        {clients.get(selectedEmail.client_id)!.first_name} {clients.get(selectedEmail.client_id)!.last_name}
                      </Link>
                    </>
                  )}
                </div>
                <div
                  className="prose prose-sm max-w-none text-foreground"
                  dangerouslySetInnerHTML={{ __html: selectedEmail.body || "" }}
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-muted-foreground text-sm">Select an email to view</p>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};

export default EmailInbox;
