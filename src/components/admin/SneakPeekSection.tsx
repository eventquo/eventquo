import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Images, Download, Heart, FolderOpen, Grid3x3, LayoutGrid, Loader2, ChevronDown, ChevronRight, ArrowLeft, Plus, X, Send, Users, FolderPlus, Upload, Check, Trash2, CheckSquare, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  thumbnailUrl: string | null;
  downloadUrl: string | null;
}

interface DriveFolder {
  id: string;
  name: string;
  thumbnailUrl?: string | null;
}

interface BreadcrumbItem {
  id: string;
  name: string;
}

interface AttachedVendor {
  id: string;
  vendor_id: string;
  name: string;
  email: string | null;
  category: string | null;
}

const SneakPeekSection = ({ tripId }: { tripId: string }) => {
  const { orgId } = useOrgId();
  const { user } = useAuth();

  // Vendor attachment state
  const [attachedVendors, setAttachedVendors] = useState<AttachedVendor[]>([]);
  const [allVendors, setAllVendors] = useState<{ id: string; name: string; email: string | null; category: string | null }[]>([]);
  const [showVendorPicker, setShowVendorPicker] = useState(false);
  const [vendorSearch, setVendorSearch] = useState("");

  // Gallery state
  const [connected, setConnected] = useState<boolean | null>(null);
  const [folderLinked, setFolderLinked] = useState(false);
  const [rootFolderId, setRootFolderId] = useState<string | null>(null);
  const [rootFolderName, setRootFolderName] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbItem[]>([]);
  const [subfolders, setSubfolders] = useState<DriveFolder[]>([]);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);
  const [showFolderPicker, setShowFolderPicker] = useState(false);
  const [folders, setFolders] = useState<DriveFolder[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [thumbSize, setThumbSize] = useState<"sm" | "md" | "lg">("sm");
  const [uploadProgress, setUploadProgress] = useState("");
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [showPickerNewFolder, setShowPickerNewFolder] = useState(false);
  const [pickerNewFolderName, setPickerNewFolderName] = useState("");
  const [creatingPickerFolder, setCreatingPickerFolder] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    loadVendors();
    loadAttachedVendors();
    checkGallerySetup();
  }, [orgId, tripId]);

  const loadVendors = async () => {
    const { data } = await supabase
      .from("vendors")
      .select("id, name, email, category")
      .eq("org_id", orgId!)
      .order("name");
    setAllVendors(data || []);
  };

  const loadAttachedVendors = async () => {
    const { data } = await (supabase.from("sneak_peek_vendors" as any) as any)
      .select("id, vendor_id, companies:vendor_id(name, email, category)")
      .eq("trip_id", tripId);
    setAttachedVendors(
      (data || []).map((r: any) => ({
        id: r.id,
        vendor_id: r.vendor_id,
        name: r.vendors?.name || "Unknown",
        email: r.vendors?.email || null,
        category: r.vendors?.category || null,
      }))
    );
  };

  const attachVendor = async (vendorId: string) => {
    if (!orgId) return;
    const { error } = await (supabase.from("sneak_peek_vendors" as any) as any).insert({
      trip_id: tripId,
      vendor_id: vendorId,
      org_id: orgId,
    });
    if (error) {
      if (error.code === "23505") toast.info("Company already attached");
      else toast.error("Failed to attach company");
      return;
    }
    toast.success("Company attached");
    loadAttachedVendors();
  };

  const removeVendor = async (id: string) => {
    await (supabase.from("sneak_peek_vendors" as any) as any).delete().eq("id", id);
    setAttachedVendors(prev => prev.filter(v => v.id !== id));
    toast.success("Company removed");
  };

  // Gallery setup
  const checkGallerySetup = async () => {
    setLoading(true);
    try {
      const { data: conn } = await supabase
        .from("google_drive_connections")
        .select("id")
        .eq("org_id", orgId!)
        .maybeSingle();
      setConnected(!!conn);
      if (!conn) { setLoading(false); return; }

      const { data: folder } = await (supabase.from("sneak_peek_folders" as any) as any)
        .select("folder_id, folder_name")
        .eq("trip_id", tripId)
        .eq("org_id", orgId!)
        .maybeSingle();

      if (folder) {
        setFolderLinked(true);
        setRootFolderId(folder.folder_id);
        setRootFolderName(folder.folder_name);
        setCurrentFolderId(folder.folder_id);
        setBreadcrumb([{ id: folder.folder_id, name: folder.folder_name }]);
        await loadContents(folder.folder_id);
      } else {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  };

  const loadContents = async (fId: string, pageToken?: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_contents", org_id: orgId, folder_id: fId, page_token: pageToken },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (pageToken) {
        setFiles(prev => [...prev, ...(data.files || [])]);
      } else {
        setSubfolders(data.subfolders || []);
        setFiles(data.files || []);
      }
      setNextPageToken(data.nextPageToken || null);
    } catch (e: any) {
      toast.error(e.message || "Failed to load gallery");
    } finally {
      setLoading(false);
    }
  };

  const navigateToFolder = async (folder: DriveFolder) => {
    setLoading(true);
    setCurrentFolderId(folder.id);
    setBreadcrumb(prev => [...prev, { id: folder.id, name: folder.name }]);
    setFiles([]);
    setSubfolders([]);
    setNextPageToken(null);
    await loadContents(folder.id);
  };

  const navigateToBreadcrumb = async (index: number) => {
    const target = breadcrumb[index];
    if (target.id === currentFolderId) return;
    setLoading(true);
    setCurrentFolderId(target.id);
    setBreadcrumb(prev => prev.slice(0, index + 1));
    setFiles([]);
    setSubfolders([]);
    setNextPageToken(null);
    await loadContents(target.id);
  };

  const openFolderPicker = async () => {
    setShowFolderPicker(true);
    setLoadingFolders(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_folders", org_id: orgId },
      });
      if (error) throw error;
      setFolders(data?.folders || []);
    } catch (e: any) {
      toast.error(e.message || "Failed to load folders");
    } finally {
      setLoadingFolders(false);
    }
  };

  const handleCreatePickerFolder = async () => {
    if (!pickerNewFolderName.trim() || !orgId) return;
    setCreatingPickerFolder(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "create_folder", org_id: orgId, folder_name: pickerNewFolderName.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const newFolder = { id: data.id, name: pickerNewFolderName.trim() };
      toast.success(`Folder "${newFolder.name}" created`);
      setPickerNewFolderName("");
      setShowPickerNewFolder(false);
      await selectFolder(newFolder);
    } catch (e: any) {
      toast.error(e.message || "Failed to create folder");
    } finally {
      setCreatingPickerFolder(false);
    }
  };

  const selectFolder = async (folder: DriveFolder) => {
    try {
      await (supabase.from("sneak_peek_folders" as any) as any).delete().eq("trip_id", tripId).eq("org_id", orgId!);
      const { error } = await (supabase.from("sneak_peek_folders" as any) as any).insert({
        trip_id: tripId,
        org_id: orgId!,
        folder_id: folder.id,
        folder_name: folder.name,
      });
      if (error) throw error;
      setRootFolderId(folder.id);
      setRootFolderName(folder.name);
      setCurrentFolderId(folder.id);
      setBreadcrumb([{ id: folder.id, name: folder.name }]);
      setFolderLinked(true);
      setShowFolderPicker(false);
      setLoading(true);
      await loadContents(folder.id);
      toast.success(`Sneak peek folder linked to "${folder.name}"`);
    } catch (e: any) {
      toast.error(e.message || "Failed to link folder");
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim() || !currentFolderId || !orgId) return;
    setCreatingFolder(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "create_folder", org_id: orgId, folder_id: currentFolderId, folder_name: newFolderName.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Folder "${newFolderName.trim()}" created`);
      setNewFolderName("");
      setShowNewFolder(false);
      setLoading(true);
      await loadContents(currentFolderId);
    } catch (e: any) {
      toast.error(e.message || "Failed to create folder");
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || !currentFolderId || !orgId) return;
    setUploading(true);
    const total = fileList.length;
    let uploaded = 0;
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const { data: { session } } = await supabase.auth.getSession();
      for (const file of Array.from(fileList)) {
        setUploadProgress(`${++uploaded}/${total}`);
        const formData = new FormData();
        formData.append("action", "upload_file");
        formData.append("org_id", orgId);
        formData.append("folder_id", currentFolderId);
        formData.append("file", file);
        const res = await fetch(
          `https://${projectId}.supabase.co/functions/v1/google-drive-proxy`,
          { method: "POST", headers: { Authorization: `Bearer ${session?.access_token}` }, body: formData }
        );
        if (!res.ok) throw new Error(`Failed to upload ${file.name}`);
      }
      toast.success(`${total} file${total > 1 ? "s" : ""} uploaded`);
      setLoading(true);
      await loadContents(currentFolderId);
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
      setUploadProgress("");
      e.target.value = "";
    }
  };

  const toggleFileSelection = (fileId: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId); else next.add(fileId);
      return next;
    });
  };

  const selectAllFiles = () => setSelectedFiles(new Set(files.map(f => f.id)));
  const clearSelection = () => setSelectedFiles(new Set());

  const handleDeleteSelected = async () => {
    if (selectedFiles.size === 0 || !orgId) return;
    if (!confirm(`Delete ${selectedFiles.size} file(s) from Google Drive? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "delete_files", org_id: orgId, file_ids: Array.from(selectedFiles) },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const failCount = data?.failed?.length || 0;
      toast.success(`Deleted ${selectedFiles.size - failCount} file(s)${failCount ? `, ${failCount} failed` : ""}`);
      setSelectedFiles(new Set());
      setLoading(true);
      await loadContents(currentFolderId!);
    } catch (e: any) {
      toast.error(e.message || "Failed to delete files");
    } finally {
      setDeleting(false);
    }
  };

  const handleSendToVendors = async () => {
    const vendorsWithEmail = attachedVendors.filter(v => v.email);
    if (vendorsWithEmail.length === 0) {
      toast.error("No companies with email addresses to send to");
      return;
    }
    if (!rootFolderId) {
      toast.error("No sneak peek folder linked");
      return;
    }
    setSending(true);
    try {
      const photoUrls = files.slice(0, 20).map(f => f.thumbnailUrl?.replace("=s800", "=s1200") || "").filter(Boolean);
      const driveLink = `https://drive.google.com/drive/folders/${currentFolderId || rootFolderId}`;

      for (const vendor of vendorsWithEmail) {
        await supabase.functions.invoke("send-email", {
          body: {
            to: vendor.email,
            subject: `Sneak Peek Photos Ready!`,
            html: `
              <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="margin-bottom: 8px;">Your Sneak Peek is Ready! 📸</h2>
                <p style="color: #666; margin-bottom: 16px;">Here's a preview of the photos from the event. We thought you'd love to see them!</p>
                <p style="margin-bottom: 24px;">
                  <a href="${driveLink}" style="display: inline-block; padding: 10px 24px; background-color: #2563eb; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">View Full Gallery on Google Drive</a>
                </p>
                ${photoUrls.length > 0 ? `
                <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 24px;">
                  ${photoUrls.slice(0, 6).map(url => `<img src="${url}" style="width: 100%; border-radius: 8px; object-fit: cover; aspect-ratio: 1;" />`).join("")}
                </div>
                ${photoUrls.length > 6 ? `<p style="color: #666; text-align: center;">+${files.length - 6} more photos</p>` : ""}
                ` : ""}
              </div>
            `,
          },
        });
      }
      toast.success(`Sneak peek sent to ${vendorsWithEmail.length} vendor${vendorsWithEmail.length > 1 ? "s" : ""}!`);
    } catch (e: any) {
      toast.error(e.message || "Failed to send sneak peek");
    } finally {
      setSending(false);
    }
  };

  const filteredVendors = allVendors.filter(v =>
    !attachedVendors.some(a => a.vendor_id === v.id) &&
    v.name.toLowerCase().includes(vendorSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Vendor Attachment Section */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
              <Users className="w-4 h-4 text-primary" />
            </span>
            Event Companies
          </h3>
          <Button size="sm" variant="outline" onClick={() => setShowVendorPicker(!showVendorPicker)} className="gap-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> Add Company
          </Button>
        </div>

        {attachedVendors.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            No companies attached yet. Add companies to send them the sneak peek.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {attachedVendors.map(v => (
              <div key={v.id} className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-muted/50 text-sm">
                <span className="font-medium text-foreground">{v.name}</span>
                {v.category && <span className="text-xs text-muted-foreground">· {v.category}</span>}
                {!v.email && <span className="text-xs text-destructive">No email</span>}
                <button onClick={() => removeVendor(v.id)} className="p-0.5 rounded-full hover:bg-background transition-colors">
                  <X className="w-3 h-3 text-muted-foreground" />
                </button>
              </div>
            ))}
          </div>
        )}

        {showVendorPicker && (
          <div className="mt-3 border border-border rounded-xl p-3 bg-background">
            <input
              type="text"
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              placeholder="Search companies…"
              className="w-full h-8 px-3 rounded-lg border border-border bg-card text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
            />
            <div className="max-h-40 overflow-y-auto space-y-0.5">
              {filteredVendors.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">No companies found</p>
              ) : (
                filteredVendors.map(v => (
                  <button
                    key={v.id}
                    onClick={() => attachVendor(v.id)}
                    className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted transition-colors text-sm flex items-center justify-between"
                  >
                    <span>{v.name} {v.category && <span className="text-xs text-muted-foreground ml-1">· {v.category}</span>}</span>
                    <Plus className="w-3.5 h-3.5 text-muted-foreground" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sneak Peek Gallery */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold tracking-widest uppercase text-foreground flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary/10">
              <Images className="w-4 h-4 text-primary" />
            </span>
            Sneak Peek Gallery
          </h3>
           <div className="flex items-center gap-2">
            <div className="flex rounded-lg border border-border overflow-hidden text-xs">
              {(["sm", "md", "lg"] as const).map(size => (
                <button
                  key={size}
                  onClick={() => setThumbSize(size)}
                  className={cn(
                    "px-2 py-1.5 transition-colors font-medium",
                    thumbSize === size ? "bg-primary text-primary-foreground" : "hover:bg-muted text-muted-foreground"
                  )}
                >
                  {size === "sm" ? "S" : size === "md" ? "M" : "L"}
                </button>
              ))}
            </div>
            {folderLinked && (
              <>
                <Button size="sm" variant="outline" onClick={() => setShowNewFolder(true)} className="gap-1.5 text-xs">
                  <FolderPlus className="w-3.5 h-3.5" /> New Folder
                </Button>
                <Button size="sm" variant="outline" className="gap-1.5 text-xs relative" disabled={uploading}>
                  <Upload className="w-3.5 h-3.5" /> {uploading ? uploadProgress : "Upload"}
                  <input type="file" multiple accept="image/*" onChange={handleUploadFiles} className="absolute inset-0 opacity-0 cursor-pointer" disabled={uploading} />
                </Button>
              </>
            )}
            {attachedVendors.length > 0 && files.length > 0 && (
              <Button size="sm" onClick={handleSendToVendors} disabled={sending} className="gap-1.5 text-xs">
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send to Companies
              </Button>
            )}
          </div>
        </div>

        {connected === false ? (
          <div className="text-center py-8">
            <Images className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground mb-4">Connect Google Drive or Dropbox in Settings → Integrations first.</p>
            <Button variant="outline" size="sm" onClick={() => window.location.href = "/admin/settings?section=connections"}>
              Go to Settings
            </Button>
          </div>
        ) : !folderLinked && !loading ? (
          <div className="text-center py-8">
            <FolderOpen className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground mb-4">Choose an existing Google Drive folder or create a new one.</p>
            <div className="flex items-center justify-center gap-2">
              <Button variant="outline" size="sm" onClick={openFolderPicker} className="gap-1.5">
                <FolderOpen className="w-4 h-4" /> Choose Folder
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShowPickerNewFolder(true)} className="gap-1.5">
                <FolderPlus className="w-4 h-4" /> Create New Folder
              </Button>
            </div>
            {showPickerNewFolder && (
              <div className="mt-4 max-w-sm mx-auto text-left border border-border rounded-xl p-3 bg-background">
                <p className="text-xs font-medium text-foreground mb-2">New folder name</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={pickerNewFolderName}
                    onChange={(e) => setPickerNewFolderName(e.target.value)}
                    placeholder="e.g. Smith Wedding Sneak Peek"
                    className="flex-1 h-8 px-3 rounded-lg border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    autoFocus
                    onKeyDown={(e) => e.key === "Enter" && handleCreatePickerFolder()}
                  />
                  <Button size="sm" onClick={handleCreatePickerFolder} disabled={creatingPickerFolder || !pickerNewFolderName.trim()} className="gap-1.5 text-xs">
                    {creatingPickerFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    Create
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setShowPickerNewFolder(false); setPickerNewFolderName(""); }} className="text-xs px-2">
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
            {showFolderPicker && (
              <div className="mt-4 max-w-sm mx-auto text-left border border-border rounded-xl p-3 bg-background">
                {loadingFolders ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-4 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading…
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {folders.map(f => (
                      <button key={f.id} onClick={() => selectFolder(f)} className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted transition-colors text-sm flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{f.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : (
          <div>
            {/* Breadcrumb */}
            <div className="flex items-center gap-1 mb-3 flex-wrap text-xs">
              {breadcrumb.map((crumb, idx) => (
                <span key={crumb.id} className="flex items-center gap-1">
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-muted-foreground" />}
                  <button
                    onClick={() => navigateToBreadcrumb(idx)}
                    className={cn(
                      "hover:underline transition-colors",
                      idx === breadcrumb.length - 1 ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
              <span className="text-muted-foreground ml-1">· {files.length} photos</span>
              <button onClick={openFolderPicker} className="ml-2 text-primary hover:underline text-xs">Change</button>
            </div>

            {breadcrumb.length > 1 && (
              <button onClick={() => navigateToBreadcrumb(breadcrumb.length - 2)} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3 transition-colors">
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}

            {showNewFolder && (
              <div className="mb-3 flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                  placeholder="Folder name…"
                  className="flex-1 h-8 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  autoFocus
                />
                <Button size="sm" onClick={handleCreateFolder} disabled={creatingFolder || !newFolderName.trim()}>
                  {creatingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Create"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setShowNewFolder(false); setNewFolderName(""); }}>Cancel</Button>
              </div>
            )}

            {showFolderPicker && (
              <div className="mb-3 border border-border rounded-xl p-3 bg-background">
                <h4 className="text-xs font-semibold mb-2">Choose folder</h4>
                {loadingFolders ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-3 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" />
                  </div>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-0.5">
                    {folders.map(f => (
                      <button key={f.id} onClick={() => selectFolder(f)} className={cn("w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted transition-colors text-sm flex items-center gap-2", f.id === rootFolderId && "bg-primary/10")}>
                        <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">{f.name}</span>
                        {f.id === rootFolderId && <Check className="w-3.5 h-3.5 text-primary ml-auto" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Subfolders */}
            {subfolders.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-4">
                {subfolders.map(sf => (
                  <button key={sf.id} onClick={() => navigateToFolder(sf)} className="group relative overflow-hidden rounded-xl border border-border bg-background hover:border-primary/40 hover:shadow-md transition-all text-center aspect-square">
                    {sf.thumbnailUrl ? (
                      <img src={sf.thumbnailUrl} alt={sf.name} className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                    ) : (
                      <div className="absolute inset-0 bg-primary/10 flex items-center justify-center">
                        <FolderOpen className="w-6 h-6 text-primary" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-2 flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-white/80 shrink-0" />
                      <span className="text-xs font-medium text-white truncate">{sf.name}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Selection bar */}
            {files.length > 0 && (
              <div className="flex items-center gap-3 mb-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={selectedFiles.size === files.length ? clearSelection : selectAllFiles}
                >
                  {selectedFiles.size === files.length ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                  {selectedFiles.size === files.length ? "Deselect All" : "Select All"}
                </Button>
                {selectedFiles.size > 0 && (
                  <>
                    <span className="text-xs text-muted-foreground">{selectedFiles.size} selected</span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={handleDeleteSelected}
                      disabled={deleting}
                    >
                      {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      Delete
                    </Button>
                  </>
                )}
              </div>
            )}

            {/* Images */}
            {files.length === 0 && subfolders.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Images className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No sneak peek photos yet. Upload some!</p>
              </div>
            ) : files.length > 0 && (
              <div className={cn(
                "grid gap-2",
                thumbSize === "sm" ? "grid-cols-4 sm:grid-cols-6" :
                thumbSize === "lg" ? "grid-cols-1 sm:grid-cols-2" :
                "grid-cols-3 sm:grid-cols-4"
              )}>
                {files.map(img => (
                  <div
                    key={img.id}
                    className={cn(
                      "group relative aspect-square overflow-hidden rounded-lg border border-border/50 bg-muted cursor-pointer hover:shadow-md transition-all",
                      selectedFiles.has(img.id) && "ring-2 ring-primary"
                    )}
                    onClick={() => setSelectedFile(img)}
                  >
                    <img src={img.thumbnailUrl || ""} alt={img.name} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleFileSelection(img.id); }}
                      className={cn(
                        "absolute top-2 left-2 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all",
                        selectedFiles.has(img.id)
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-white/70 bg-black/30 text-transparent opacity-0 group-hover:opacity-100"
                      )}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {nextPageToken && (
              <div className="text-center mt-4">
                <Button variant="outline" size="sm" onClick={() => loadContents(currentFolderId!, nextPageToken)} className="gap-1.5 text-xs">
                  <ChevronDown className="w-3.5 h-3.5" /> Load More
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {selectedFile && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setSelectedFile(null)}>
          <div className="relative max-w-4xl max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <img src={selectedFile.thumbnailUrl?.replace("=s800", "=s1600") || ""} alt={selectedFile.name} className="max-w-full max-h-[85vh] object-contain rounded-lg" />
            <button className="absolute top-2 right-2 text-white/80 hover:text-white text-2xl leading-none p-2" onClick={() => setSelectedFile(null)}>×</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SneakPeekSection;
