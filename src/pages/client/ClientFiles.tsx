import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import { Loader2, Download, FileText, File, Image, FileSpreadsheet, FileVideo, FileAudio, FolderOpen, LayoutGrid, List as ListIcon, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, parseISO } from "date-fns";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Provider = "google_drive" | "dropbox";
interface VisibleFile {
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

function getFileIcon(name: string, mimeType: string | null) {
  const ext = (name || "").split(".").pop()?.toLowerCase() || "";
  const mt = mimeType || "";
  if (["jpg","jpeg","png","gif","webp","svg","bmp","heic"].includes(ext) || mt.startsWith("image/"))
    return <Image className="w-4 h-4 text-[hsl(var(--icon-sky))]" />;
  if (["mp4","mov","avi","mkv","webm"].includes(ext) || mt.startsWith("video/"))
    return <FileVideo className="w-4 h-4 text-purple-500" />;
  if (["mp3","wav","flac","aac","ogg"].includes(ext) || mt.startsWith("audio/"))
    return <FileAudio className="w-4 h-4 text-orange-500" />;
  if (["xls","xlsx","csv"].includes(ext) || mt.includes("spreadsheet"))
    return <FileSpreadsheet className="w-4 h-4 text-green-600" />;
  if (ext === "pdf" || mt === "application/pdf")
    return <FileText className="w-4 h-4 text-red-500" />;
  return <File className="w-4 h-4 text-muted-foreground" />;
}

const ClientFiles = () => {
  const { clientIds, loading: ctxLoading } = useClientPortal();
  const [files, setFiles] = useState<VisibleFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [sortBy, setSortBy] = useState<"name" | "modified">("name");

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      try {
        // Trips this client owns / is linked to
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
          .or(orParts.join(","));
        if (error) throw error;
        const enriched = (data || []).map((f: any) => ({
          ...f,
          trip_name: f.trip_id ? tripMap.get(f.trip_id) : undefined,
        }));
        setFiles(enriched);
      } catch (e: any) {
        toast.error("Failed to load files");
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [ctxLoading, clientIds.join(",")]);

  const sorted = [...files].sort((a, b) => {
    if (sortBy === "name") return (a.file_name || "").localeCompare(b.file_name || "");
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });

  const handleDownload = async (f: VisibleFile) => {
    setDownloading(f.id);
    try {
      const fn = f.provider === "dropbox" ? "dropbox-proxy" : "google-drive-proxy";
      const body: any = { action: "get_download_url", org_id: f.org_id, file_name: f.file_name };
      if (f.provider === "dropbox") body.file_path = f.provider_file_id;
      else body.file_id = f.provider_file_id;
      const { data, error } = await supabase.functions.invoke(fn, { body });
      if (error) throw error;
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = f.file_name || "file"; a.click();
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

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">My Files</h1>
          <p className="text-sm text-muted-foreground mt-1">Files your planner has shared with you</p>
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5">
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sort: {sortBy === "name" ? "Name" : "Modified"}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setSortBy("name")}>Name</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSortBy("modified")}>Modified</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="inline-flex rounded-md border border-border overflow-hidden">
            <button onClick={() => setViewMode("list")} className={cn("p-1.5 transition-colors", viewMode === "list" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50")} aria-label="List view">
              <ListIcon className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setViewMode("grid")} className={cn("p-1.5 transition-colors border-l border-border", viewMode === "grid" ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/50")} aria-label="Grid view">
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="border-2 border-dashed border-border rounded-lg p-12 text-center">
          <FolderOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground mb-1">No files shared yet</p>
          <p className="text-xs text-muted-foreground">When your planner shares files with you, they'll appear here.</p>
        </div>
      ) : viewMode === "list" ? (
        <div className="border border-border rounded-lg divide-y divide-border bg-background">
          {sorted.map(f => (
            <div key={f.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50 transition-colors group">
              {getFileIcon(f.file_name || "", f.mime_type)}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{f.file_name || "Untitled file"}</p>
                <p className="text-[11px] text-muted-foreground">
                  {f.trip_name ? `${f.trip_name} · ` : ""}{format(parseISO(f.updated_at), "MMM d, yyyy")}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => handleDownload(f)} disabled={downloading === f.id} className="h-8 px-2 gap-1.5">
                {downloading === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                <span className="text-xs">Download</span>
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {sorted.map(f => (
            <div key={f.id} className="group relative flex flex-col rounded-lg border border-border bg-background hover:shadow-sm transition-all overflow-hidden">
              <div className="flex items-center justify-center bg-muted/30 aspect-square">
                <div className="scale-[2.5]">{getFileIcon(f.file_name || "", f.mime_type)}</div>
              </div>
              <div className="p-2 border-t border-border">
                <p className="text-xs font-medium text-foreground truncate" title={f.file_name || ""}>{f.file_name || "Untitled"}</p>
                {f.trip_name && <p className="text-[10px] text-muted-foreground truncate">{f.trip_name}</p>}
              </div>
              <Button variant="secondary" size="sm" onClick={() => handleDownload(f)} disabled={downloading === f.id} className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity h-6 w-6 p-0">
                {downloading === f.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ClientFiles;
