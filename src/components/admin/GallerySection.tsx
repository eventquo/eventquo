import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Images, Download, Heart, FolderOpen, Grid3x3, LayoutGrid, Loader2,
  ChevronDown, ChevronRight, ChevronLeft, Check, ArrowLeft, FolderPlus, Upload, Plus,
  Trash2, CheckSquare, Square, Calendar, ImageIcon, X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */
interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  thumbnailUrl: string | null;
  downloadUrl: string | null;
  width?: number;
  height?: number;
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

interface GalleryRecord {
  id: string;
  folder_id: string;
  folder_name: string | null;
  created_at: string;
  cover_url?: string | null;
  subfolder_covers?: Record<string, string> | null;
  thumbnailUrl?: string | null;
  imageCount?: number;
  provider?: string;
}

type StorageProvider = "google_drive" | "dropbox" | null;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
const GallerySection = ({ tripId }: { tripId: string }) => {
  const { orgId } = useOrgId();
  const { user } = useAuth();

  // Top-level galleries list
  const [galleries, setGalleries] = useState<GalleryRecord[]>([]);
  const [loadingGalleries, setLoadingGalleries] = useState(true);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [provider, setProvider] = useState<StorageProvider>(null);
  const [showCreateGallery, setShowCreateGallery] = useState(false);
  const [newGalleryName, setNewGalleryName] = useState("");
  const [creatingGallery, setCreatingGallery] = useState(false);
  const [showExistingPicker, setShowExistingPicker] = useState(false);
  const [existingFolders, setExistingFolders] = useState<DriveFolder[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(false);

  // Gallery detail (drill-in) state
  const [activeGallery, setActiveGallery] = useState<GalleryRecord | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "masonry">("grid");
  const [thumbSize, setThumbSize] = useState<"sm" | "md" | "lg">("sm");
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbItem[]>([]);
  const [subfolders, setSubfolders] = useState<DriveFolder[]>([]);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [subfolderCovers, setSubfolderCovers] = useState<Record<string, string>>({});

  /* ---- Init ---- */
  useEffect(() => {
    if (!orgId) return;
    checkConnection();
  }, [orgId, tripId]);

  const proxyFn = provider === "dropbox" ? "dropbox-proxy" : "google-drive-proxy";
  const providerLabel = provider === "dropbox" ? "Dropbox" : "Google Drive";

  const checkConnection = async () => {
    setLoadingGalleries(true);
    try {
      // Check Google Drive first
      const { data: gConn } = await supabase
        .from("google_drive_connections")
        .select("id")
        .eq("org_id", orgId!)
        .maybeSingle();
      if (gConn) {
        setConnected(true);
        setProvider("google_drive");
        await loadGalleries();
        return;
      }
      // Check Dropbox
      const { data: dConn } = await supabase
        .from("dropbox_connections")
        .select("id")
        .eq("org_id", orgId!)
        .maybeSingle();
      if (dConn) {
        setConnected(true);
        setProvider("dropbox");
        await loadGalleries();
        return;
      }
      setConnected(false);
    } catch {
      // ignore
    } finally {
      setLoadingGalleries(false);
    }
  };

  /* ---- Galleries list ---- */
  const loadGalleries = async () => {
    const { data } = await supabase
      .from("gallery_folders")
      .select("id, folder_id, folder_name, created_at, cover_url, subfolder_covers")
      .eq("trip_id", tripId)
      .eq("org_id", orgId!)
      .order("created_at", { ascending: false });

    const records: GalleryRecord[] = (data || []).map(r => ({
      id: r.id,
      folder_id: r.folder_id,
      folder_name: r.folder_name,
      created_at: r.created_at,
      cover_url: (r as any).cover_url || null,
    }));

    // Fetch thumbnail + image count for each gallery in parallel (recursive)
    const enriched = await Promise.all(
      records.map(async (g) => {
        try {
          const { data: meta } = await supabase.functions.invoke(proxyFn, {
            body: { action: "get_folder_thumbnail", org_id: orgId, folder_id: g.folder_id },
          });
          return {
            ...g,
            thumbnailUrl: g.cover_url || meta?.thumbnailUrl || null,
            imageCount: meta?.imageCount || 0,
          };
        } catch {
          return { ...g, thumbnailUrl: g.cover_url || null };
        }
      })
    );
    setGalleries(enriched);
  };

  const handleCreateGallery = async () => {
    if (!newGalleryName.trim() || !orgId) return;
    setCreatingGallery(true);
    try {
      // Create folder in Google Drive root
      const { data, error } = await supabase.functions.invoke(proxyFn, {
        body: { action: "create_folder", org_id: orgId, folder_name: newGalleryName.trim() },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // Link it
      await supabase.from("gallery_folders").insert({
        trip_id: tripId,
        org_id: orgId,
        folder_id: data.id,
        folder_name: newGalleryName.trim(),
        provider: provider || "google_drive",
      } as any);
      toast.success(`Gallery "${newGalleryName.trim()}" created`);
      setNewGalleryName("");
      setShowCreateGallery(false);
      await loadGalleries();
    } catch (e: any) {
      toast.error(e.message || "Failed to create gallery");
    } finally {
      setCreatingGallery(false);
    }
  };

  const handleLinkExistingFolder = async (folder: DriveFolder) => {
    if (!orgId) return;
    try {
      await supabase.from("gallery_folders").insert({
        trip_id: tripId,
        org_id: orgId,
        folder_id: folder.id,
        folder_name: folder.name,
        provider: provider || "google_drive",
      } as any);
      toast.success(`Gallery "${folder.name}" linked`);
      setShowExistingPicker(false);
      await loadGalleries();
    } catch (e: any) {
      if (e?.code === "23505") toast.info("Folder already linked");
      else toast.error(e.message || "Failed to link folder");
    }
  };

  const handleDeleteGallery = async (galleryId: string, name: string) => {
    if (!confirm(`Remove "${name}" gallery from this event? (The ${providerLabel} folder won't be deleted)`)) return;
    await supabase.from("gallery_folders").delete().eq("id", galleryId);
    setGalleries(prev => prev.filter(g => g.id !== galleryId));
    toast.success("Gallery removed");
  };

  const openExistingPicker = async () => {
    setShowExistingPicker(true);
    setLoadingExisting(true);
    try {
      const { data, error } = await supabase.functions.invoke(proxyFn, {
        body: { action: "list_folders", org_id: orgId },
      });
      if (error) throw error;
      setExistingFolders(data?.folders || []);
    } catch (e: any) {
      toast.error(e.message || "Failed to load folders");
    } finally {
      setLoadingExisting(false);
    }
  };

  /* ---- Gallery detail ---- */
  const openGallery = async (gallery: GalleryRecord) => {
    setActiveGallery(gallery);
    setCurrentFolderId(gallery.folder_id);
    setBreadcrumb([{ id: gallery.folder_id, name: gallery.folder_name || "Gallery" }]);
    setFiles([]);
    setSubfolders([]);
    setSelectedFiles(new Set());
    setSubfolderCovers((gallery.subfolder_covers as Record<string, string>) || {});
    setLoading(true);
    await loadContents(gallery.folder_id);
    await loadFavorites();
  };

  const closeGallery = () => {
    setActiveGallery(null);
    setFiles([]);
    setSubfolders([]);
    setBreadcrumb([]);
    setSelectedFiles(new Set());
    setSelectedFile(null);
    loadGalleries(); // refresh counts/thumbnails
  };

  const loadContents = async (fId: string, pageToken?: string) => {
    try {
      const { data, error } = await supabase.functions.invoke(proxyFn, {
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
      setLoadingMore(false);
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

  const loadFavorites = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("gallery_favorites")
      .select("file_id")
      .eq("trip_id", tripId)
      .eq("user_id", user.id);
    if (data) setFavorites(new Set(data.map(f => f.file_id)));
  };

  const toggleFavorite = async (fileId: string) => {
    if (!user || !orgId) return;
    const isFav = favorites.has(fileId);
    const newFavs = new Set(favorites);
    if (isFav) {
      newFavs.delete(fileId);
      setFavorites(newFavs);
      await supabase.from("gallery_favorites").delete()
        .eq("trip_id", tripId).eq("file_id", fileId).eq("user_id", user.id);
    } else {
      newFavs.add(fileId);
      setFavorites(newFavs);
      await supabase.from("gallery_favorites")
        .insert({ trip_id: tripId, org_id: orgId, file_id: fileId, user_id: user.id });
    }
  };

  const handleDownload = async (file: DriveFile) => {
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/${proxyFn}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
          body: JSON.stringify({ action: "get_download_url", org_id: orgId, file_id: file.id, file_path: (file as any).path_lower, file_name: file.name }),
        }
      );
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      toast.error(e.message || "Failed to download file");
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
    if (!confirm(`Delete ${selectedFiles.size} file(s) from ${providerLabel}? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke(proxyFn, {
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

  const handleCreateFolder = async () => {
    if (!newFolderName.trim() || !currentFolderId || !orgId) return;
    setCreatingFolder(true);
    try {
      const { data, error } = await supabase.functions.invoke(proxyFn, {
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
          `https://${projectId}.supabase.co/functions/v1/${proxyFn}`,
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

  const handleSetCover = async (file: DriveFile) => {
    if (!activeGallery) return;
    const coverUrl = file.thumbnailUrl?.replace("=s800", "=s400") || file.thumbnailUrl;
    await supabase.from("gallery_folders").update({ cover_url: coverUrl } as any).eq("id", activeGallery.id);
    toast.success("Gallery cover photo set");
    setSelectedFile(null);
  };

  const handleSetFolderCover = async (file: DriveFile) => {
    if (!activeGallery || !currentFolderId) return;
    // Only applies when inside a subfolder (not the root gallery folder)
    if (currentFolderId === activeGallery.folder_id) {
      // At root level, set as gallery cover instead
      return handleSetCover(file);
    }
    const coverUrl = file.thumbnailUrl?.replace("=s800", "=s400") || file.thumbnailUrl;
    if (!coverUrl) return;
    const updated = { ...subfolderCovers, [currentFolderId]: coverUrl };
    setSubfolderCovers(updated);
    await supabase.from("gallery_folders").update({ subfolder_covers: updated } as any).eq("id", activeGallery.id);
    toast.success("Folder cover set");
    setSelectedFile(null);
  };

  const navigateLightbox = (direction: "prev" | "next") => {
    if (!selectedFile || files.length === 0) return;
    const idx = files.findIndex(f => f.id === selectedFile.id);
    if (idx === -1) return;
    const newIdx = direction === "next" ? (idx + 1) % files.length : (idx - 1 + files.length) % files.length;
    setSelectedFile(files[newIdx]);
  };

  /* ================================================================ */
  /*  RENDER — Not connected                                          */
  /* ================================================================ */
  if (connected === false && !loadingGalleries) {
    return (
      <div className="text-center py-16">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Images className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">Gallery</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
          Connect Google Drive or Dropbox in Settings → Integrations to create photo galleries.
        </p>
        <Button variant="outline" onClick={() => window.location.href = "/admin/settings?section=connections"}>
          Go to Settings
        </Button>
      </div>
    );
  }

  /* ================================================================ */
  /*  RENDER — Gallery Detail (inside a gallery)                       */
  /* ================================================================ */
  if (activeGallery) {
    return (
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <button
              onClick={closeGallery}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-1"
            >
              <ArrowLeft className="w-4 h-4" /> All Galleries
            </button>
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Images className="w-5 h-5 text-primary" /> {activeGallery.folder_name}
            </h2>
            <div className="flex items-center gap-1 mt-1 flex-wrap">
              {breadcrumb.map((crumb, idx) => (
                <span key={crumb.id} className="flex items-center gap-1 text-xs">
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
              <span className="text-xs text-muted-foreground ml-1">
                · {subfolders.length > 0 ? `${subfolders.length} folders, ` : ""}{files.length} photos
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => setShowNewFolder(true)} className="gap-1.5 text-xs">
              <FolderPlus className="w-3.5 h-3.5" /> New Folder
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs relative" disabled={uploading}>
              <Upload className="w-3.5 h-3.5" /> {uploading ? uploadProgress : "Upload"}
              <input type="file" multiple accept="image/*" onChange={handleUploadFiles} className="absolute inset-0 opacity-0 cursor-pointer" disabled={uploading} />
            </Button>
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
            <div className="flex rounded-lg border border-border overflow-hidden">
              <button onClick={() => setViewMode("grid")} className={cn("p-1.5 transition-colors", viewMode === "grid" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                <Grid3x3 className="w-4 h-4" />
              </button>
              <button onClick={() => setViewMode("masonry")} className={cn("p-1.5 transition-colors", viewMode === "masonry" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Back inside subfolder */}
        {breadcrumb.length > 1 && (
          <button
            onClick={() => navigateToBreadcrumb(breadcrumb.length - 2)}
            className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to {breadcrumb[breadcrumb.length - 2].name}
          </button>
        )}

        {/* New folder form */}
        {showNewFolder && (
          <div className="mb-4 flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-primary shrink-0" />
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
              placeholder="Folder name…"
              className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
            />
            <Button size="sm" onClick={handleCreateFolder} disabled={creatingFolder || !newFolderName.trim()} className="gap-1.5">
              {creatingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Create
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setShowNewFolder(false); setNewFolderName(""); }}>Cancel</Button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {/* Subfolders */}
             {subfolders.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-6">
                {subfolders.map((sf) => {
                  const folderCover = subfolderCovers[sf.id] || sf.thumbnailUrl;
                  return (
                  <button
                    key={sf.id}
                    onClick={() => navigateToFolder(sf)}
                    className="group relative overflow-hidden rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all text-left aspect-[3/2]"
                  >
                    {folderCover ? (
                      <img src={folderCover} alt={sf.name} className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
                    ) : (
                      <div className="absolute inset-0 bg-primary/10 flex items-center justify-center">
                        <FolderOpen className="w-8 h-8 text-primary" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    <div className="absolute bottom-0 left-0 right-0 p-3">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-white/80 shrink-0" />
                        <span className="text-sm font-semibold text-white truncate">{sf.name}</span>
                      </div>
                    </div>
                  </button>
                  );
                })}
              </div>
            )}

            {subfolders.length === 0 && files.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <Images className="w-10 h-10 mx-auto mb-3 opacity-40" />
                <p className="text-sm">No images or folders found here. Upload some photos to get started.</p>
              </div>
            )}

            {files.length > 0 && (
              <>
                <div className="flex items-center gap-3 mb-3">
                  <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={selectedFiles.size === files.length ? clearSelection : selectAllFiles}>
                    {selectedFiles.size === files.length ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                    {selectedFiles.size === files.length ? "Deselect All" : "Select All"}
                  </Button>
                  {selectedFiles.size > 0 && (
                    <>
                      <span className="text-xs text-muted-foreground">{selectedFiles.size} selected</span>
                      <Button variant="outline" size="sm" className="gap-1.5 text-xs text-destructive hover:text-destructive hover:bg-destructive/10" onClick={handleDeleteSelected} disabled={deleting}>
                        {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        Delete
                      </Button>
                    </>
                  )}
                </div>

                <div className={cn(
                  viewMode === "grid"
                    ? cn("grid gap-3", thumbSize === "sm" ? "grid-cols-3 sm:grid-cols-5 md:grid-cols-6" : thumbSize === "lg" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-3")
                    : cn("gap-3 space-y-3", thumbSize === "sm" ? "columns-3 sm:columns-5" : thumbSize === "lg" ? "columns-1 sm:columns-2" : "columns-2 sm:columns-3")
                )}>
                  {files.map((img) => (
                    <div
                      key={img.id}
                      className={cn(
                        "group relative overflow-hidden rounded-xl border border-border/50 bg-muted cursor-pointer transition-all hover:shadow-lg hover:-translate-y-0.5",
                        viewMode === "grid" ? "aspect-square" : "break-inside-avoid",
                        selectedFiles.has(img.id) && "ring-2 ring-primary"
                      )}
                      onClick={() => setSelectedFile(img)}
                    >
                      <img src={img.thumbnailUrl || ""} alt={img.name} className={cn("w-full object-cover transition-transform duration-300 group-hover:scale-105", viewMode === "grid" ? "h-full" : "h-auto")} loading="lazy" />
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleFileSelection(img.id); }}
                        className={cn(
                          "absolute top-2 left-2 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all",
                          selectedFiles.has(img.id) ? "bg-primary border-primary text-primary-foreground" : "border-white/70 bg-black/30 text-transparent opacity-0 group-hover:opacity-100"
                        )}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                          <p className="text-white text-sm font-medium truncate">{img.name}</p>
                          <div className="flex gap-1.5">
                            <button onClick={(e) => { e.stopPropagation(); toggleFavorite(img.id); }} className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 transition-colors">
                              <Heart className={cn("w-4 h-4", favorites.has(img.id) ? "fill-red-500 text-red-500" : "text-white")} />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleDownload(img); }} className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 transition-colors">
                              <Download className="w-4 h-4 text-white" />
                            </button>
                          </div>
                        </div>
                      </div>
                      {favorites.has(img.id) && (
                        <div className="absolute top-2 right-2"><Heart className="w-4 h-4 fill-red-500 text-red-500 drop-shadow" /></div>
                      )}
                    </div>
                  ))}
                </div>

                {nextPageToken && (
                  <div className="text-center mt-6">
                    <Button variant="outline" onClick={() => { setLoadingMore(true); loadContents(currentFolderId!, nextPageToken); }} disabled={loadingMore} className="gap-2">
                      {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronDown className="w-4 h-4" />}
                      Load More
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* Lightbox with prev/next */}
        {selectedFile && (
          <div
            className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
            onClick={() => setSelectedFile(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") navigateLightbox("next");
              else if (e.key === "ArrowLeft") navigateLightbox("prev");
              else if (e.key === "Escape") setSelectedFile(null);
            }}
            tabIndex={0}
            ref={(el) => el?.focus()}
          >
            {/* Prev arrow */}
            {files.length > 1 && (
              <button
                onClick={(e) => { e.stopPropagation(); navigateLightbox("prev"); }}
                className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm transition-colors"
              >
                <ChevronLeft className="w-6 h-6 text-white" />
              </button>
            )}

            {/* Next arrow */}
            {files.length > 1 && (
              <button
                onClick={(e) => { e.stopPropagation(); navigateLightbox("next"); }}
                className="absolute right-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm transition-colors"
              >
                <ChevronRight className="w-6 h-6 text-white" />
              </button>
            )}

            <div className="relative max-w-4xl max-h-[90vh]" onClick={e => e.stopPropagation()}>
              <img src={selectedFile.thumbnailUrl?.replace("=s800", "=s1600") || ""} alt={selectedFile.name} className="max-w-full max-h-[85vh] object-contain rounded-lg" />
              
              {/* Counter */}
              {files.length > 1 && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 text-xs text-white/60 font-mono bg-black/40 backdrop-blur-sm px-3 py-1 rounded-full">
                  {files.findIndex(f => f.id === selectedFile.id) + 1} / {files.length}
                </div>
              )}

              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 flex-wrap justify-center">
                <Button size="sm" variant="secondary" onClick={() => toggleFavorite(selectedFile.id)} className="gap-1.5">
                  <Heart className={cn("w-4 h-4", favorites.has(selectedFile.id) ? "fill-red-500 text-red-500" : "")} />
                  {favorites.has(selectedFile.id) ? "Favorited" : "Favorite"}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleDownload(selectedFile)} className="gap-1.5">
                  <Download className="w-4 h-4" /> Download
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleSetCover(selectedFile)} className="gap-1.5">
                  <ImageIcon className="w-4 h-4" /> Gallery Cover
                </Button>
                {currentFolderId && currentFolderId !== activeGallery?.folder_id && (
                  <Button size="sm" variant="secondary" onClick={() => handleSetFolderCover(selectedFile)} className="gap-1.5">
                    <FolderOpen className="w-4 h-4" /> Folder Cover
                  </Button>
                )}
              </div>
              <button className="absolute top-2 right-2 text-white/80 hover:text-white p-2 rounded-full bg-black/30 hover:bg-black/50 transition-colors" onClick={() => setSelectedFile(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ================================================================ */
  /*  RENDER — Galleries List (top-level)                              */
  /* ================================================================ */
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Images className="w-5 h-5 text-primary" /> Galleries
        </h2>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={openExistingPicker} className="gap-1.5 text-xs">
            <FolderOpen className="w-3.5 h-3.5" /> Link Existing
          </Button>
          <Button size="sm" onClick={() => setShowCreateGallery(true)} className="gap-1.5 text-xs">
            <Plus className="w-3.5 h-3.5" /> New Gallery
          </Button>
        </div>
      </div>

      {/* Create gallery inline form */}
      {showCreateGallery && (
        <div className="mb-4 rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium text-foreground mb-2">Create a new gallery</p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newGalleryName}
              onChange={(e) => setNewGalleryName(e.target.value)}
              placeholder="e.g. Wedding Day Photos"
              className="flex-1 h-9 px-3 rounded-lg border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleCreateGallery()}
            />
            <Button size="sm" onClick={handleCreateGallery} disabled={creatingGallery || !newGalleryName.trim()} className="gap-1.5">
              {creatingGallery ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Create
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setShowCreateGallery(false); setNewGalleryName(""); }}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Link existing folder picker */}
      {showExistingPicker && (
        <div className="mb-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-foreground">Link an existing Google Drive folder</p>
            <button onClick={() => setShowExistingPicker(false)} className="p-1 rounded-md hover:bg-muted"><X className="w-4 h-4 text-muted-foreground" /></button>
          </div>
          {loadingExisting ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-4 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading folders…
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-0.5">
              {existingFolders.map(f => (
                <button
                  key={f.id}
                  onClick={() => handleLinkExistingFolder(f)}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted transition-colors text-sm flex items-center gap-2"
                >
                  <FolderOpen className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loadingGalleries ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : galleries.length === 0 ? (
        <div className="text-center py-16">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
            <Images className="w-8 h-8 text-primary" />
          </div>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
            No galleries yet. Create a new gallery or link an existing Google Drive folder.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {galleries.map((g) => (
            <div
              key={g.id}
              className="group relative rounded-xl border border-border bg-card overflow-hidden hover:border-primary/40 hover:shadow-md transition-all cursor-pointer aspect-[3/2]"
              onClick={() => openGallery(g)}
            >
              {/* Full cover image */}
              {g.thumbnailUrl ? (
                <img src={g.thumbnailUrl} alt={g.folder_name || ""} className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
              ) : (
                <div className="absolute inset-0 bg-muted flex items-center justify-center">
                  <Images className="w-10 h-10 text-muted-foreground/30" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              {/* Delete button */}
              <button
                onClick={(e) => { e.stopPropagation(); handleDeleteGallery(g.id, g.folder_name || "Gallery"); }}
                className="absolute top-3 right-3 p-1.5 rounded-md bg-black/30 text-white/70 hover:text-white hover:bg-destructive/80 transition-all opacity-0 group-hover:opacity-100 backdrop-blur-sm"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              {/* Bottom info overlay */}
              <div className="absolute bottom-0 left-0 right-0 p-4">
                <h3 className="font-semibold text-white text-sm truncate mb-1.5">{g.folder_name || "Untitled Gallery"}</h3>
                <div className="flex items-center gap-3 text-[11px] text-white/60">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {format(new Date(g.created_at), "MMM d, yyyy")}
                  </span>
                  {g.imageCount !== undefined && (
                    <span className="flex items-center gap-1">
                      <ImageIcon className="w-3 h-3" />
                      {g.imageCount} {g.imageCount === 1 ? "image" : "images"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default GallerySection;
