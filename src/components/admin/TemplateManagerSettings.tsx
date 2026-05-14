import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Loader2, FileText, FileSpreadsheet, File as FileIcon, Upload, Plus,
  Trash2, Pencil, ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface TemplateFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  modifiedTime: string | null;
  webViewLink: string | null;
}

function fileIcon(mimeType: string, name: string) {
  if (mimeType.includes("spreadsheet")) return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
  if (mimeType.includes("document")) return <FileText className="w-4 h-4 text-blue-600" />;
  if (name.endsWith(".pdf")) return <FileText className="w-4 h-4 text-red-500" />;
  return <FileIcon className="w-4 h-4 text-muted-foreground" />;
}

export default function TemplateManagerSettings() {
  const { orgId } = useOrgId();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [templatesFolderId, setTemplatesFolderId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [files, setFiles] = useState<TemplateFile[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Create dialog
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"doc" | "sheet">("doc");
  const [creating, setCreating] = useState(false);

  // Rename
  const [renameTarget, setRenameTarget] = useState<TemplateFile | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const loadFiles = useCallback(async (folderId: string) => {
    if (!orgId) return;
    setRefreshing(true);
    const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
      body: { action: "list_all_contents", org_id: orgId, folder_id: folderId },
    });
    setRefreshing(false);
    if (error || (data as any)?.error) {
      toast.error((data as any)?.error || "Failed to load templates");
      return;
    }
    setFiles((data as any)?.files || []);
  }, [orgId]);

  // Init
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data: conn } = await supabase
        .from("google_drive_connections")
        .select("id, templates_folder_id")
        .eq("org_id", orgId)
        .maybeSingle();
      if (cancelled) return;
      if (!conn) {
        setConnected(false);
        setLoading(false);
        return;
      }
      setConnected(true);
      let fid = (conn as any).templates_folder_id as string | null;
      if (!fid) {
        const { data: ensured, error } = await supabase.functions.invoke("google-drive-proxy", {
          body: { action: "ensure_templates_folder", org_id: orgId },
        });
        if (error || (ensured as any)?.error) {
          toast.error((ensured as any)?.error || "Failed to set up Templates folder");
          setLoading(false);
          return;
        }
        fid = (ensured as any).folder_id;
      }
      setTemplatesFolderId(fid);
      if (fid) await loadFiles(fid);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [orgId, loadFiles]);

  const handleCreate = async () => {
    if (!newName.trim() || !orgId || !templatesFolderId) return;
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: {
          action: "create_doc",
          org_id: orgId,
          folder_id: templatesFolderId,
          name: newName.trim(),
          doc_type: newType,
        },
      });
      if (error || (data as any)?.error) throw new Error((data as any)?.error || "Failed");
      toast.success("Template created");
      const link = (data as any)?.webViewLink;
      if (link) window.open(link, "_blank");
      setShowCreate(false);
      setNewName("");
      setNewType("doc");
      await loadFiles(templatesFolderId);
    } catch (e: any) {
      toast.error(e.message || "Failed to create template");
    } finally {
      setCreating(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list || list.length === 0 || !orgId || !templatesFolderId) return;
    setUploading(true);
    try {
      for (const file of Array.from(list)) {
        const formData = new FormData();
        formData.append("action", "upload_file");
        formData.append("org_id", orgId);
        formData.append("folder_id", templatesFolderId);
        formData.append("file", file);
        const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
          body: formData,
        });
        if (error || (data as any)?.error) throw new Error((data as any)?.error || "Upload failed");
      }
      toast.success(`${list.length} file(s) uploaded`);
      await loadFiles(templatesFolderId);
    } catch (err: any) {
      toast.error(err.message || "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleRename = async () => {
    if (!renameTarget || !renameValue.trim() || !orgId) return;
    const newN = renameValue.trim();
    if (newN === renameTarget.name) { setRenameTarget(null); return; }
    const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
      body: { action: "rename_file", org_id: orgId, file_id: renameTarget.id, new_name: newN },
    });
    if (error || (data as any)?.error) {
      toast.error((data as any)?.error || "Rename failed");
      return;
    }
    toast.success("Renamed");
    setRenameTarget(null);
    if (templatesFolderId) await loadFiles(templatesFolderId);
  };

  const handleDelete = async (file: TemplateFile) => {
    if (!orgId) return;
    if (!confirm(`Delete template "${file.name}"? This will move it to Google Drive trash.`)) return;
    const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
      body: { action: "delete_files", org_id: orgId, file_ids: [file.id] },
    });
    if (error || (data as any)?.error) {
      toast.error((data as any)?.error || "Delete failed");
      return;
    }
    toast.success("Template deleted");
    if (templatesFolderId) await loadFiles(templatesFolderId);
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-border p-6 flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading templates...
      </div>
    );
  }

  if (connected === false) {
    return (
      <div className="rounded-lg border border-border p-6">
        <h3 className="font-semibold text-base mb-1">Document Templates</h3>
        <p className="text-sm text-muted-foreground">
          Connect Google Drive above to manage document templates.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <div>
          <h3 className="font-semibold text-base">Document Templates</h3>
          <p className="text-sm text-muted-foreground mt-0.5">
            Files in your Google Drive <span className="font-mono">/Templates</span> folder. Use these as starting points when creating new documents on events and contacts.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" className="gap-1.5 relative" disabled={uploading}>
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Upload</span>
            <input
              type="file"
              multiple
              onChange={handleUpload}
              className="absolute inset-0 opacity-0 cursor-pointer"
              disabled={uploading}
            />
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)} className="gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            New Template
          </Button>
        </div>
      </div>

      {refreshing && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Loader2 className="w-3 h-3 animate-spin" /> Refreshing...
        </div>
      )}

      {files.length === 0 ? (
        <div className="text-center py-10 text-sm text-muted-foreground border border-dashed rounded-md">
          No templates yet. Click <span className="font-medium">New Template</span> to create your first one.
        </div>
      ) : (
        <div className="divide-y divide-border border border-border rounded-md">
          {files.map((f) => (
            <div key={f.id} className="flex items-center gap-3 px-3 py-2 hover:bg-accent/50 group">
              {fileIcon(f.mimeType, f.name)}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{f.name}</div>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {f.webViewLink && (
                  <Button variant="ghost" size="sm" className="h-7 w-7 p-0" asChild>
                    <a href={f.webViewLink} target="_blank" rel="noreferrer" title="Open">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </Button>
                )}
                <Button
                  variant="ghost" size="sm" className="h-7 w-7 p-0"
                  onClick={() => { setRenameTarget(f); setRenameValue(f.name); }}
                  title="Rename"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive"
                  onClick={() => handleDelete(f)}
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Template</DialogTitle>
            <DialogDescription>Create a new Google Doc or Sheet inside your Templates folder.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="tpl-name">Template Name</Label>
              <Input
                id="tpl-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Wedding Day Timeline"
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && !creating && handleCreate()}
                style={{ fontSize: 16 }}
              />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewType("doc")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md border p-3 text-sm transition-colors",
                    newType === "doc" ? "border-primary bg-accent" : "border-border hover:bg-accent/50"
                  )}
                >
                  <FileText className="w-4 h-4 text-blue-600" />
                  Google Doc
                </button>
                <button
                  type="button"
                  onClick={() => setNewType("sheet")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md border p-3 text-sm transition-colors",
                    newType === "sheet" ? "border-primary bg-accent" : "border-border hover:bg-accent/50"
                  )}
                >
                  <FileSpreadsheet className="w-4 h-4 text-green-600" />
                  Google Sheet
                </button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowCreate(false)} disabled={creating}>Cancel</Button>
            <Button onClick={handleCreate} disabled={creating || !newName.trim()}>
              {creating && <Loader2 className="w-4 h-4 animate-spin mr-1.5" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename dialog */}
      <Dialog open={!!renameTarget} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename Template</DialogTitle>
          </DialogHeader>
          <Input
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleRename()}
            autoFocus
            style={{ fontSize: 16 }}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>Cancel</Button>
            <Button onClick={handleRename} disabled={!renameValue.trim() || renameValue.trim() === renameTarget?.name}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
