import { useState, useEffect, useRef } from "react";
import { useOrgId } from "@/hooks/useOrgId";
import { Mail, Send, Loader2, FileText, Save, Braces, Users, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";
import { supabase } from "@/integrations/supabase/client";
import EmailTagApply, { applyTagToContacts } from "@/components/admin/EmailTagApply";
import { toast } from "sonner";
import { useConnectedInbox } from "@/hooks/useConnectedInbox";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogDescription,
} from "@/components/ui/responsive-dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface MsgTemplate {
  id: string;
  name: string;
  subject: string | null;
  body: string;
  category_id: string | null;
}

interface TemplateCategory {
  id: string;
  name: string;
  color: string;
}

interface BulkEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedEmails: string[];
  selectedIds: string[];
  userId: string;
  onComplete?: () => void;
}

const BulkEmailDialog = ({
  open,
  onOpenChange,
  selectedEmails,
  selectedIds,
  userId,
  onComplete,
}: BulkEmailDialogProps) => {
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendProgress, setSendProgress] = useState(0);
  const [sendTotal, setSendTotal] = useState(0);
  const [templates, setTemplates] = useState<MsgTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState("");
  const [applyTagId, setApplyTagId] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [categories, setCategories] = useState<TemplateCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const { hasConnectedInbox } = useConnectedInbox();
  const { orgId } = useOrgId();

  useEffect(() => {
    if (open) {
      setSubject("");
      setBody("");
      setPreviewText("");
      setShowTemplates(false);
      setShowSaveTemplate(false);
      setSaveTemplateName("");
      setApplyTagId(null);
      setSelectedCategoryId(null);
      (async () => {
        const [{ data: tplData }, { data: catData }] = await Promise.all([
          (supabase.from("message_templates" as any).select("id, name, subject, body, category_id").eq("org_id", orgId).order("name") as any),
          (supabase.from("template_categories" as any).select("id, name, color").eq("org_id", orgId).order("sort_order").order("name") as any),
        ]);
        setTemplates((tplData as MsgTemplate[]) || []);
        setCategories((catData as TemplateCategory[]) || []);
      })();
    }
  }, [open]);

  const emails = selectedEmails.filter(Boolean);

  // Check for unsubscribed contacts in selection
  const [unsubCount, setUnsubCount] = useState(0);
  useEffect(() => {
    if (!open || selectedIds.length === 0) { setUnsubCount(0); return; }
    (async () => {
      const { count } = await supabase
        .from("clients")
        .select("id", { count: "exact", head: true })
        .in("id", selectedIds)
        .eq("email_status", "unsubscribed");
      setUnsubCount(count || 0);
    })();
  }, [open, selectedIds]);

  const hasTokens = /\{\{[a-z_]+\}\}/i.test(body) || /\{\{[a-z_]+\}\}/i.test(subject);

  const htmlToPlain = (html: string) => {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div.textContent || div.innerText || "";
  };

  const copyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    toast.success(`${token} copied to clipboard`);
  };

  // Ref-based sending state so the loop survives even if the dialog tries to close
  const sendingRef = useRef(false);

  const handleOpenChange = (val: boolean) => {
    // Prevent closing while a send is in progress
    if (!val && sendingRef.current) return;
    onOpenChange(val);
  };

  const handleSend = async () => {
    if (!body.trim()) return;
    setSending(true);
    sendingRef.current = true;

    if (hasConnectedInbox) {
      try {
        // Create a batch record to track this mass send
        let batchId: string | null = null;
        if (orgId) {
          const { data: { user } } = await supabase.auth.getUser();
          const { data: batchRow } = await (supabase.from("email_batches" as any).insert({
            org_id: orgId,
            subject: subject.trim() || "(no subject)",
            total_count: hasTokens ? selectedIds.length : emails.length,
            sent_count: 0,
            status: "sending",
            created_by: user?.id,
          } as any).select("id").single() as any);
          batchId = batchRow?.id ?? null;
        }

        if (hasTokens) {
          // Send individual personalized emails per contact
          let successCount = 0;
          let failCount = 0;
          setSendProgress(0);
          setSendTotal(selectedIds.length);
          for (let i = 0; i < selectedIds.length; i++) {
            const clientId = selectedIds[i];
            const email = selectedEmails[i];
            if (!email) continue;
            try {
              const { error } = await supabase.functions.invoke("send-email", {
                body: {
                  to: [email],
                  subject,
                  body,
                  preview_text: previewText || undefined,
                  client_id: clientId,
                  batch_id: batchId,
                },
              });
              if (error) throw error;
              successCount++;
            } catch {
              failCount++;
            }
            setSendProgress(i + 1);
            // Update batch progress
            if (batchId) {
              await (supabase.from("email_batches" as any).update({ sent_count: i + 1 } as any).eq("id", batchId) as any);
            }
          }
          // Mark batch complete
          if (batchId) {
            await (supabase.from("email_batches" as any).update({ status: "complete", sent_count: successCount, completed_at: new Date().toISOString() } as any).eq("id", batchId) as any);
          }

          if (applyTagId && selectedIds.length > 0) {
            await applyTagToContacts(applyTagId, selectedIds);
          }

          setSending(false);
          sendingRef.current = false;
          onOpenChange(false);
          if (failCount > 0) {
            toast.warning(`Sent ${successCount} personalized emails, ${failCount} failed${applyTagId ? " + tag applied" : ""}`);
          } else {
            toast.success(`Sent ${successCount} personalized emails${applyTagId ? " + tag applied" : ""}`);
          }
          onComplete?.();
        } else {
          // Send single BCC email (no tokens)
          const { error } = await supabase.functions.invoke("send-email", {
            body: {
              bcc: emails,
              subject,
              body,
              preview_text: previewText || undefined,
              batch_id: batchId,
            },
          });
          if (error) throw error;

          // Mark batch complete immediately for BCC sends
          if (batchId) {
            await (supabase.from("email_batches" as any).update({ status: "complete", sent_count: emails.length, completed_at: new Date().toISOString() } as any).eq("id", batchId) as any);
          }

          if (applyTagId && selectedIds.length > 0) {
            await applyTagToContacts(applyTagId, selectedIds);
          }

          setSending(false);
          sendingRef.current = false;
          onOpenChange(false);
          toast.success(`Email sent via connected inbox & logged on ${selectedIds.length} contacts${applyTagId ? " + tag applied" : ""}`);
          onComplete?.();
        }
      } catch (err) {
        console.error("Bulk send error:", err);
        toast.error("Failed to send email via connected inbox");
        setSending(false);
        sendingRef.current = false;
      }
    } else {
      // Fallback: open default email client
      const { copyAndOpenMailto } = await import("@/lib/clipboard-email");
      await copyAndOpenMailto({ bcc: emails, subject, htmlBody: body });
      toast.success("Formatted email copied — paste into your email body");

      const noteContent = `${subject ? `Subject: ${subject}\n\n` : ""}${htmlToPlain(body)}`;
      const inserts = selectedIds.map(clientId => ({
        client_id: clientId,
        user_id: userId,
        content: noteContent.trim(),
        comm_type: "email" as const,
        subject: subject.trim() || null,
      }));

      for (let i = 0; i < inserts.length; i += 50) {
        const batch = inserts.slice(i, i + 50);
        await supabase.from("client_comments").insert(batch as any);
      }

      if (applyTagId && selectedIds.length > 0) {
        await applyTagToContacts(applyTagId, selectedIds);
      }

      setSending(false);
      sendingRef.current = false;
      onOpenChange(false);
      toast.success(`Email opened & logged as note on ${selectedIds.length} contacts${applyTagId ? " + tag applied" : ""}`);
      onComplete?.();
    }
  };

  const applyTemplate = (tpl: MsgTemplate) => {
    setBody(tpl.body);
    if (tpl.subject) setSubject(tpl.subject);
    setShowTemplates(false);
  };

  const handleSaveAsTemplate = async () => {
    if (!saveTemplateName.trim() || !body.trim()) return;
    setSavingTemplate(true);
    const { error } = await (supabase.from("message_templates" as any) as any).insert({
      name: saveTemplateName.trim(),
      subject: subject.trim() || null,
      body: body,
      channel: "email",
      org_id: orgId,
    });
    setSavingTemplate(false);
    if (error) {
      toast.error("Failed to save template");
      return;
    }
    toast.success("Saved as template");
    setShowSaveTemplate(false);
    setSaveTemplateName("");
    const { data } = await (supabase.from("message_templates" as any).select("id, name, subject, body, category_id").eq("org_id", orgId).order("name") as any);
    setTemplates((data as MsgTemplate[]) || []);
  };

  return (
    <ResponsiveDialog open={open} onOpenChange={handleOpenChange}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <Mail className="w-4 h-4 text-primary" />
          <ResponsiveDialogTitle>Mass Email</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogDescription className="sr-only">
          Compose a mass email to selected contacts
        </ResponsiveDialogDescription>

        <div className="flex flex-col flex-1 min-h-0 py-4 gap-5">
          {/* Unsubscribed contacts warning */}
          {unsubCount > 0 && (
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-300/40 shrink-0">
              <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="text-sm text-orange-700 dark:text-orange-400">
                <span className="font-semibold">{unsubCount}</span> contact{unsubCount > 1 ? "s have" : " has"} unsubscribed and will be skipped.
              </span>
            </div>
          )}

          {/* Recipients pill */}
          <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-muted/50 border border-border shrink-0">
            <Users className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{emails.length}</span> recipients in BCC
            </span>
          </div>

          {/* Subject */}
          <div className="shrink-0">
            <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">Subject</Label>
            <Input
              placeholder="Email subject…"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          {/* Preview Text */}
          {hasConnectedInbox && (
            <div className="shrink-0">
              <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">Preview Text</Label>
              <Input
                placeholder="Text shown in inbox before opening…"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
              />
            </div>
          )}

          {/* Quick actions bar */}
          <div className="shrink-0 flex items-center gap-2 flex-wrap">
            <Popover open={showTemplates} onOpenChange={setShowTemplates}>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5">
                  <FileText className="w-3 h-3" />
                  Templates
                </Button>
              </PopoverTrigger>
              {templates.length > 0 && (
                <PopoverContent className="w-72 p-0" align="start" side="bottom">
                  {/* Category tabs */}
                  {categories.length > 0 && (
                    <div className="flex items-center gap-1 px-2 pt-2 pb-1 flex-wrap border-b border-border">
                      <button
                        onClick={() => setSelectedCategoryId(null)}
                        className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                          selectedCategoryId === null
                            ? "bg-primary/15 text-primary"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        All
                      </button>
                      {categories.map(cat => (
                        <button
                          key={cat.id}
                          onClick={() => setSelectedCategoryId(cat.id)}
                          className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                            selectedCategoryId === cat.id
                              ? "text-primary"
                              : "text-muted-foreground hover:bg-muted"
                          }`}
                          style={selectedCategoryId === cat.id ? { backgroundColor: `${cat.color}20` } : undefined}
                        >
                          <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ backgroundColor: cat.color }} />
                          {cat.name}
                        </button>
                      ))}
                    </div>
                  )}
                  {/* Template list */}
                  <div className="max-h-[250px] overflow-y-auto p-1.5 space-y-0.5 overscroll-contain" onWheel={(e) => e.stopPropagation()}>
                    {(() => {
                      const filtered = selectedCategoryId
                        ? templates.filter(t => t.category_id === selectedCategoryId)
                        : templates;
                      if (filtered.length === 0) {
                        return (
                          <p className="text-xs text-muted-foreground text-center py-4">
                            No templates in this category
                          </p>
                        );
                      }
                      return filtered.map(tpl => (
                        <button
                          key={tpl.id}
                          onClick={() => applyTemplate(tpl)}
                          className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors truncate text-foreground"
                        >
                          {tpl.name}
                        </button>
                      ));
                    })()}
                  </div>
                </PopoverContent>
              )}
            </Popover>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5">
                  <Braces className="w-3 h-3" />
                  Tokens
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-52 p-1.5" align="start" side="bottom">
                <div className="max-h-48 overflow-y-auto space-y-0.5">
                  {EMAIL_TOKENS.map(t => (
                    <button
                      key={t.token}
                      onClick={() => copyToken(t.token)}
                      className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted rounded-md transition-colors text-foreground flex items-center justify-between gap-2"
                    >
                      <span>{t.label}</span>
                      <span className="text-muted-foreground font-mono text-[10px]">{t.token}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1.5"
              onClick={() => setShowSaveTemplate(!showSaveTemplate)}
              disabled={!body.trim()}
            >
              <Save className="w-3 h-3" />
              Save as template
            </Button>

            <div className="h-5 w-px bg-border mx-0.5" />

            <EmailTagApply selectedTagId={applyTagId} onTagChange={setApplyTagId} />
          </div>

          {/* Save template inline form */}
          {showSaveTemplate && (
            <div className="shrink-0 flex items-center gap-2">
              <Input
                placeholder="Template name…"
                value={saveTemplateName}
                onChange={(e) => setSaveTemplateName(e.target.value)}
                className="h-8 text-xs flex-1"
                autoFocus
              />
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs gap-1"
                disabled={!saveTemplateName.trim() || savingTemplate}
                onClick={handleSaveAsTemplate}
              >
                {savingTemplate ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                Save
              </Button>
            </div>
          )}

          {/* Body editor */}
          <div className="flex flex-col flex-1 min-h-0">
            <Label className="text-xs font-medium text-muted-foreground mb-1.5 block shrink-0">Message</Label>
            <div className="flex-1 min-h-0 overflow-auto rounded-lg">
              <RichTextEditor
                content={body}
                onChange={setBody}
                placeholder="Compose your email…"
                compact
              />
            </div>
          </div>

          {/* Footer */}
          <div className="shrink-0 space-y-4 pt-3 border-t border-border">
            <div className="flex items-start gap-2.5 rounded-lg bg-muted/40 px-3.5 py-3">
              <Mail className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                {hasConnectedInbox ? (
                  hasTokens ? (
                    <>
                      <span className="font-medium text-foreground">Personalized send:</span> Each of the {emails.length} recipients will receive an individual email with tokens replaced. This may take a moment.
                    </>
                  ) : (
                    <>
                      <span className="font-medium text-foreground">Connected inbox:</span> This email will be sent directly via your linked account to {emails.length} recipients in BCC with open &amp; click tracking.
                    </>
                  )
                ) : (
                  <>
                    <span className="font-medium text-foreground">Batch mode:</span> All {emails.length} recipients in BCC. Tokens like {`{{first_name}}`} won't personalize in mailto mode.
                  </>
                )}
              </p>
            </div>
            {sending && sendTotal > 0 ? (
              <div className="w-full space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Sending personalized emails…</span>
                  <span className="font-medium text-foreground">{sendProgress} / {sendTotal}</span>
                </div>
                <Progress value={(sendProgress / sendTotal) * 100} className="h-2" />
              </div>
            ) : (
              <div className="flex gap-3 justify-end">
                <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={sending}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSend}
                  disabled={sending || !body.trim() || emails.length === 0}
                  className="gap-2"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {hasConnectedInbox ? "Send Email" : "Send & Log"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
};

export default BulkEmailDialog;
