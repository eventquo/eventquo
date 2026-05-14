import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import {
  Loader2, Download, FileText, File, Image as ImageIcon, FileSpreadsheet,
  FileVideo, FileAudio, FolderOpen, ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";

const FOLDER_MIME = "application/vnd.google-apps.folder";

type Provider = "google_drive" | "dropbox";
interface VisibleRow {
  id: string;
  org_id: string;
  trip_id: string | null;
  client_id: string | null;
  provider: Provider;
  provider_file_id: string;
  file_name: string | null;
  mime_type: string | null;
  updated_at: string;
  trip_name?: string;
}

interface FolderTile extends VisibleRow {
  thumbnailUrl?: string | null;
  thumbLoading?: boolean;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
  modifiedTime?: string | null;
  webViewLink?: string | null;
}

function getFileIcon(name: string, mimeType: string | null) {
  const ext = (name || "").split(".").pop()?.toLowerCase() || "";
  const mt = mimeType || "";
  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "heic"].includes(ext) || mt.startsWith("image/"))
    return <ImageIcon className="w-4 h-4 text-[hsl(var(--icon-sky))]" />;
  if (["mp4", "mov", "avi", "mkv", "webm"].includes(ext) || mt.startsWith("video/"))
    return <FileVideo className="w-4 h-4 text-purple-500" />;
  if (["mp3", "wav", "flac", "aac", "ogg"].includes(ext) || mt.startsWith("audio/"))
    return <FileAudio className="w-4 h-4 text-orange-500" />;
  if (["xls", "xlsx", "csv"].includes(ext) || mt.includes("spreadsheet"))
    return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
  if (ext === "pdf" || mt === "application/pdf")
    return <FileText className="w-4 h-4 text-red-500" />;
  return <File className="w-4 h-4 text-muted-foreground" />;
}

const ClientFiles = () => {
  const { clientIds, loading: ctxLoading } = useClientPortal();
  const [folders, setFolders] = useState<FolderTile[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  // Drill-down state
  const [openFolder, setOpenFolder] = useState<FolderTile | null>(null);
  const [folderFiles, setFolderFiles] = useState<DriveFile[]>([]);
  const [folderSubfolders, setFolderSubfolders] = useState<{ id: string; name: string }[]>([]);
  const [folderLoading, setFolderLoading] = useState(false);
  const [crumbs, setCrumbs] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        const [{ data: tripsOwned }, { data: linked }] = await Promise.all([
          supabase.from("trips").select("id, name").in("client_id", clientIds),
          supabase.from("trip_clients").select("trip_id, trips(id, name)").in("client_id", clientIds),
        ]);
        const tripMap = new Map<string, string>();
        (tripsOwned || []).forEach((t: any) => tripMap.set(t.id, t.name));
        (linked || []).forEach((r: any) => { if (r.trips) tripMap.set(r.trips.id, r.trips.name); });
        const tripIds = Array.from(tripMap.keys());

        const orParts: string[] = [];
        if (tripIds.length > 0) orParts.push(`trip_id.in.(${tripIds.join(",")})`);
        orParts.push(`client_id.in.(${clientIds.join(",")})`);

        const { data, error } = await (supabase as any)
          .from("file_visibility")
          .select("*")
          .eq("is_client_visible", true)
          .eq("mime_type", FOLDER_MIME)
          .or(orParts.join(","));
        if (error) throw error;
        const enriched: FolderTile[] = (data || []).map((f: any) => ({
          ...f,
          trip_name: f.trip_id ? tripMap.get(f.trip_id) : undefined,
          thumbLoading: true,
        }));
        setFolders(enriched);

        // Lazy-fetch thumbnails
        enriched.forEach(async (folder) => {
          try {
            const { data: t } = await supabase.functions.invoke("google-drive-proxy", {
              body: { action: "get_folder_thumbnail", org_id: folder.org_id, folder_id: folder.provider_file_id },
            });
            setFolders(prev => prev.map(p => p.id === folder.id
              ? { ...p, thumbnailUrl: t?.thumbnailUrl || null, thumbLoading: false }
              : p));
          } catch {
            setFolders(prev => prev.map(p => p.id === folder.id ? { ...p, thumbLoading: false } : p));
          }
        });
      } catch {
        toast.error("Failed to load files");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [ctxLoading, clientIds.join(",")]);

  const openFolderById = async (folder: FolderTile, subId?: string, subName?: string) => {
    setFolderLoading(true);
    try {
      const targetId = subId || folder.provider_file_id;
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_all_contents", org_id: folder.org_id, folder_id: targetId },
      });
      if (error) throw error;
      setFolderSubfolders(data?.subfolders || []);
      setFolderFiles(data?.files || []);
      if (!subId) {
        setOpenFolder(folder);
        setCrumbs([{ id: folder.provider_file_id, name: folder.file_name || "Folder" }]);
      } else {
        setCrumbs(prev => [...prev, { id: subId, name: subName || "Folder" }]);
      }
    } catch {
      toast.error("Failed to open folder");
    } finally {
      setFolderLoading(false);
    }
  };

  const navigateCrumb = async (idx: number) => {
    if (!openFolder) return;
    const target = crumbs[idx];
    setFolderLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_all_contents", org_id: openFolder.org_id, folder_id: target.id },
      });
      if (error) throw error;
      setFolderSubfolders(data?.subfolders || []);
      setFolderFiles(data?.files || []);
      setCrumbs(prev => prev.slice(0, idx + 1));
    } catch {
      toast.error("Failed to load folder");
    } finally {
      setFolderLoading(false);
    }
  };

  const closeFolder = () => {
    setOpenFolder(null);
    setFolderFiles([]);
    setFolderSubfolders([]);
    setCrumbs([]);
  };

  const handleDownload = async (file: DriveFile, orgId: string, provider: Provider) => {
    setDownloading(file.id);
    try {
      const fn = provider === "dropbox" ? "dropbox-proxy" : "google-drive-proxy";
      const { data, error } = await supabase.functions.invoke(fn, {
        body: { action: "get_download_url", org_id: orgId, file_id: file.id, file_name: file.name },
      });
      if (error) throw error;
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = file.name || "file"; a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Download failed");
    } finally {
      setDownloading(null);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;
  }

  // Drill-down view
  if (openFolder) {
    return (
      <div className="max-w-6xl mx-auto p-4 sm:p-6">
        <div className="flex items-center gap-2 mb-4">
          <Button variant="ghost" size="sm" onClick={closeFolder} className="gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back to folders
          </Button>
        </div>
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-4 flex-wrap">
          {crumbs.map((c, i) => (
            <span key={c.id} className="flex items-center gap-1.5">
              <button
                onClick={() => navigateCrumb(i)}
                className={i === crumbs.length - 1 ? "text-foreground font-medium" : "hover:text-foreground"}
              >
                {c.name}
              </button>
              {i < crumbs.length - 1 && <span>/</span>}
            </span>
          ))}
        </div>

        {folderLoading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : folderSubfolders.length === 0 && folderFiles.length === 0 ? (
          <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
            <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">This folder is empty.</p>
          </div>
        ) : (
          <div className="border border-border rounded-lg divide-y divide-border bg-background">
            {folderSubfolders.map(sf => (
              <button
                key={sf.id}
                onClick={() => openFolderById(openFolder, sf.id, sf.name)}
                className="flex items-center gap-3 w-full px-4 py-3 text-left hover:bg-muted/50 transition-colors"
              >
                <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-sm font-medium text-foreground truncate flex-1">{sf.name}</span>
              </button>
            ))}
            {folderFiles.map(f => (
              <div key={f.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group">
                {getFileIcon(f.name, f.mimeType)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{f.name}</p>
                  {f.modifiedTime && (
                    <p className="text-[11px] text-muted-foreground">{format(parseISO(f.modifiedTime), "MMM d, yyyy")}</p>
                  )}
                </div>
                <Button
                  variant="ghost" size="sm"
                  onClick={() => handleDownload(f, openFolder.org_id, openFolder.provider)}
                  disabled={downloading === f.id}
                  className="h-8 px-2 gap-1.5"
                >
                  {downloading === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span className="text-xs">Download</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Main folder grid
  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">My Files</h1>
        <p className="text-sm text-muted-foreground mt-1">Folders your planner has shared with you</p>
      </div>

      {folders.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
          <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground mb-1">No folders shared yet</p>
          <p className="text-xs text-muted-foreground">When your planner shares a folder with you, it'll appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {folders.map(folder => (
            <button
              key={folder.id}
              onClick={() => openFolderById(folder)}
              className="group flex flex-col rounded-lg border border-border bg-background hover:shadow-md transition-all overflow-hidden text-left"
            >
              <div className="relative flex items-center justify-center bg-muted/30 aspect-square overflow-hidden">
                {folder.thumbLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                ) : folder.thumbnailUrl ? (
                  <img
                    src={folder.thumbnailUrl}
                    alt={folder.file_name || "Folder"}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                  />
                ) : (
                  <FolderOpen className="w-12 h-12 text-amber-500" />
                )}
              </div>
              <div className="p-3 border-t border-border">
                <p className="text-sm font-medium text-foreground truncate" title={folder.file_name || ""}>
                  {folder.file_name || "Folder"}
                </p>
                {folder.trip_name && (
                  <p className="text-[11px] text-muted-foreground truncate">{folder.trip_name}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ClientFiles;
