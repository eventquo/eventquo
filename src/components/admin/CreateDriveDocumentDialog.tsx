import { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, FileText, FileSpreadsheet, Sparkles, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type DocType = "doc" | "sheet";
type Step = "choice" | "blank" | "template";

interface TemplateFile {
  id: string;
  name: string;
  mimeType: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgId: string | null;
  destinationFolderId: string | null;
  onCreated?: () => void;
}

export default function CreateDriveDocumentDialog({
  open, onOpenChange, orgId, destinationFolderId, onCreated,
}: Props) {
  const [step, setStep] = useState<Step>("choice");
  const [docType, setDocType] = useState<DocType>("doc");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  // Templates state
  const [templatesFolderId, setTemplatesFolderId] = useState<string | null>(null);
  const [loadingTemplatesFolder, setLoadingTemplatesFolder] = useState(false);
  const [templates, setTemplates] = useState<TemplateFile[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");

  const nameInputRef = useRef<HTMLInputElement>(null);

  // Reset on open
  useEffect(() => {
    if (open) {
      setStep("choice");
      setName("");
      setDocType("doc");
      setSelectedTemplateId("");
    }
  }, [open]);

  // Load templates folder id once
  useEffect(() => {
    if (!open || !orgId) return;
    let cancelled = false;
    (async () => {
      setLoadingTemplatesFolder(true);
      const { data } = await supabase
        .from("google_drive_connections")
        .select("templates_folder_id")
        .eq("org_id", orgId)
        .maybeSingle();
      if (cancelled) return;
      setTemplatesFolderId((data as any)?.templates_folder_id || null);
      setLoadingTemplatesFolder(false);
    })();
    return () => { cancelled = true; };
  }, [open, orgId]);

  // Auto-focus name input when in name-entry steps
  useEffect(() => {
    if (step === "blank" || step === "template") {
      setTimeout(() => nameInputRef.current?.focus(), 50);
    }
  }, [step]);

  // Fetch templates when entering template step
  useEffect(() => {
    if (step !== "template" || !orgId || !templatesFolderId) return;
    let cancelled = false;
    (async () => {
      setLoadingTemplates(true);
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_all_contents", org_id: orgId, folder_id: templatesFolderId },
      });
      if (cancelled) return;
      setLoadingTemplates(false);
      if (error || (data as any)?.error) {
        toast.error((data as any)?.error || "Failed to load templates");
        return;
      }
      const files = ((data as any)?.files || []).filter((f: any) =>
        f.mimeType === "application/vnd.google-apps.document" ||
        f.mimeType === "application/vnd.google-apps.spreadsheet"
      );
      setTemplates(files);
    })();
    return () => { cancelled = true; };
  }, [step, orgId, templatesFolderId]);

  const handleCreateBlank = async () => {
    if (!name.trim() || !orgId || !destinationFolderId) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: {
          action: "create_doc",
          org_id: orgId,
          folder_id: destinationFolderId,
          name: name.trim(),
          doc_type: docType,
        },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || "Failed");
      toast.success("Document created");
      const link = (data as any)?.webViewLink;
      if (link) window.open(link, "_blank");
      onOpenChange(false);
      onCreated?.();
    } catch (e: any) {
      toast.error(e.message || "Failed to create document");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFromTemplate = async () => {
    if (!name.trim() || !selectedTemplateId || !orgId || !destinationFolderId) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: {
          action: "copy_file",
          org_id: orgId,
          file_id: selectedTemplateId,
          folder_id: destinationFolderId,
          name: name.trim(),
        },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || "Failed");
      toast.success("Document created from template");
      const link = (data as any)?.webViewLink;
      if (link) window.open(link, "_blank");
      onOpenChange(false);
      onCreated?.();
    } catch (e: any) {
      toast.error(e.message || "Failed to create document");
    } finally {
      setBusy(false);
    }
  };

  const noTemplatesFolder = !loadingTemplatesFolder && !templatesFolderId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {(step === "blank" || step === "template") && (
              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 -ml-1" onClick={() => setStep("choice")}>
                <ArrowLeft className="w-4 h-4" />
              </Button>
            )}
            {step === "choice" && "New Document"}
            {step === "blank" && "Start from Blank"}
            {step === "template" && "Start from Template"}
          </DialogTitle>
          <DialogDescription>
            {step === "choice" && "Create a new Google Doc or Sheet inside this folder."}
            {step === "blank" && "Choose a name and type for your new document."}
            {step === "template" && "Pick a template to copy and give your new document a name."}
          </DialogDescription>
        </DialogHeader>

        {step === "choice" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
            <button
              onClick={() => setStep("blank")}
              className="flex flex-col items-center justify-center text-center gap-2 rounded-lg border border-border p-5 hover:border-primary hover:bg-accent transition-colors"
            >
              <FileText className="w-8 h-8 text-primary" />
              <div className="font-medium text-sm">Start from Blank</div>
              <div className="text-xs text-muted-foreground">Empty Google Doc or Sheet</div>
            </button>
            <button
              onClick={() => setStep("template")}
              disabled={noTemplatesFolder}
              className={cn(
                "flex flex-col items-center justify-center text-center gap-2 rounded-lg border border-border p-5 transition-colors",
                noTemplatesFolder
                  ? "opacity-60 cursor-not-allowed"
                  : "hover:border-primary hover:bg-accent"
              )}
            >
              <Sparkles className="w-8 h-8 text-primary" />
              <div className="font-medium text-sm">Start from Template</div>
              <div className="text-xs text-muted-foreground">
                {noTemplatesFolder ? "Set up templates in Settings" : "Copy from your saved templates"}
              </div>
            </button>
          </div>
        )}

        {step === "blank" && (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="doc-name">Document Name</Label>
              <Input
                id="doc-name"
                ref={nameInputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Untitled document"
                onKeyDown={(e) => e.key === "Enter" && !busy && handleCreateBlank()}
                style={{ fontSize: 16 }}
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDocType("doc")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md border p-3 text-sm transition-colors",
                    docType === "doc" ? "border-primary bg-accent" : "border-border hover:bg-accent/50"
                  )}
                >
                  <FileText className="w-4 h-4 text-blue-600" />
                  Google Doc
                </button>
                <button
                  type="button"
                  onClick={() => setDocType("sheet")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md border p-3 text-sm transition-colors",
                    docType === "sheet" ? "border-primary bg-accent" : "border-border hover:bg-accent/50"
                  )}
                >
                  <FileSpreadsheet className="w-4 h-4 text-green-600" />
                  Google Sheet
                </button>
              </div>
            </div>
          </div>
        )}

        {step === "template" && (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Template</Label>
              {loadingTemplates ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading templates...
                </div>
              ) : templates.length === 0 ? (
                <div className="text-sm text-muted-foreground">
                  No templates found. Add some in Settings → Templates.
                </div>
              ) : (
                <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                  <SelectTrigger><SelectValue placeholder="Select a template" /></SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        <div className="flex items-center gap-2">
                          {t.mimeType.includes("spreadsheet")
                            ? <FileSpreadsheet className="w-4 h-4 text-green-600" />
                            : <FileText className="w-4 h-4 text-blue-600" />}
                          {t.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-doc-name">New Document Name</Label>
              <Input
                id="new-doc-name"
                ref={nameInputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Untitled document"
                onKeyDown={(e) => e.key === "Enter" && !busy && handleCreateFromTemplate()}
                style={{ fontSize: 16 }}
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          {step === "blank" && (
            <Button onClick={handleCreateBlank} disabled={busy || !name.trim() || !destinationFolderId}>
              {busy && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Create
            </Button>
          )}
          {step === "template" && (
            <Button
              onClick={handleCreateFromTemplate}
              disabled={busy || !name.trim() || !selectedTemplateId || !destinationFolderId}
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Create
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
