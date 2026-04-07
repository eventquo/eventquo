import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useClientPortal } from "@/hooks/useClientPortal";
import { useAuth } from "@/hooks/useAuth";
import OrgSectionHeader from "@/components/client/OrgSectionHeader";
import { Button } from "@/components/ui/button";
import { Images, Download, Heart, FolderOpen, Grid3x3, LayoutGrid, Loader2, ChevronDown, ChevronRight, ChevronLeft, ArrowLeft, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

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

interface GalleryEvent {
  tripId: string;
  tripName: string;
  orgId: string;
  folderId: string;
  folderName: string;
  coverUrl?: string;
}

const ClientGalleryViewer = ({ event }: { event: GalleryEvent }) => {
  const { user } = useAuth();
  const [viewMode, setViewMode] = useState<"grid" | "masonry">("grid");
  const [thumbSize, setThumbSize] = useState<"sm" | "md" | "lg">("sm");
  const [currentFolderId, setCurrentFolderId] = useState(event.folderId);
  const [breadcrumb, setBreadcrumb] = useState<BreadcrumbItem[]>([{ id: event.folderId, name: event.folderName }]);
  const [subfolders, setSubfolders] = useState<DriveFolder[]>([]);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);

  useEffect(() => {
    loadContents(event.folderId);
    loadFavorites();
  }, [event.folderId]);

  const loadContents = async (fId: string, pageToken?: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
        body: { action: "list_contents", org_id: event.orgId, folder_id: fId, page_token: pageToken },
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
      .eq("trip_id", event.tripId)
      .eq("user_id", user.id);
    if (data) setFavorites(new Set(data.map(f => f.file_id)));
  };

  const toggleFavorite = async (fileId: string) => {
    if (!user) return;
    const isFav = favorites.has(fileId);
    const newFavs = new Set(favorites);
    if (isFav) {
      newFavs.delete(fileId);
      setFavorites(newFavs);
      await supabase.from("gallery_favorites").delete()
        .eq("trip_id", event.tripId).eq("file_id", fileId).eq("user_id", user.id);
    } else {
      newFavs.add(fileId);
      setFavorites(newFavs);
      await supabase.from("gallery_favorites").insert({
        trip_id: event.tripId, org_id: event.orgId, file_id: fileId, user_id: user.id,
      });
    }
  };

  const handleDownload = async (file: DriveFile) => {
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `https://${projectId}.supabase.co/functions/v1/google-drive-proxy`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({ action: "get_download_url", org_id: event.orgId, file_id: file.id, file_name: file.name }),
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
      toast.error(e.message || "Failed to download");
    }
  };

  const handleDownloadAll = async () => {
    toast.info("Downloading all photos…");
    for (const file of files) {
      await handleDownload(file);
    }
    toast.success("All downloads started");
  };

  const navigateLightbox = (direction: "prev" | "next") => {
    if (!selectedFile || files.length === 0) return;
    const idx = files.findIndex(f => f.id === selectedFile.id);
    if (idx === -1) return;
    const newIdx = direction === "next" ? (idx + 1) % files.length : (idx - 1 + files.length) % files.length;
    setSelectedFile(files[newIdx]);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="flex items-center gap-1 flex-wrap text-xs">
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
            <span className="text-muted-foreground ml-1">
              · {subfolders.length > 0 ? `${subfolders.length} folders, ` : ""}{files.length} photos
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {files.length > 0 && (
            <Button variant="outline" size="sm" onClick={handleDownloadAll} className="gap-1.5 text-xs">
              <Download className="w-3.5 h-3.5" /> Download All
            </Button>
          )}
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
            <button
              onClick={() => setViewMode("grid")}
              className={cn("p-1.5 transition-colors", viewMode === "grid" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("masonry")}
              className={cn("p-1.5 transition-colors", viewMode === "masonry" ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {breadcrumb.length > 1 && (
        <button
          onClick={() => navigateToBreadcrumb(breadcrumb.length - 2)}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to {breadcrumb[breadcrumb.length - 2].name}
        </button>
      )}

      {/* Subfolders */}
      {subfolders.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mb-6">
          {subfolders.map((sf) => (
            <button
              key={sf.id}
              onClick={() => navigateToFolder(sf)}
              className="group relative overflow-hidden rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-md transition-all text-left aspect-[2/3]"
            >
              {sf.thumbnailUrl ? (
                <img src={sf.thumbnailUrl} alt={sf.name} className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" />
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
          ))}
        </div>
      )}

      {/* Images */}
      {subfolders.length === 0 && files.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <Images className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p className="text-sm">No photos in this folder yet.</p>
        </div>
      ) : files.length > 0 && (
        <>
          <div className={cn(
            viewMode === "grid"
              ? cn(
                  "grid gap-3",
                  thumbSize === "sm" ? "grid-cols-3 sm:grid-cols-5 md:grid-cols-6" :
                  thumbSize === "lg" ? "grid-cols-1 sm:grid-cols-2" :
                  "grid-cols-2 sm:grid-cols-3"
                )
              : cn(
                  "gap-3 space-y-3",
                  thumbSize === "sm" ? "columns-3 sm:columns-5" :
                  thumbSize === "lg" ? "columns-1 sm:columns-2" :
                  "columns-2 sm:columns-3"
                )
          )}>
            {files.map((img) => (
              <div
                key={img.id}
                className={cn(
                  "group relative overflow-hidden rounded-xl border border-border/50 bg-muted cursor-pointer transition-all hover:shadow-lg hover:-translate-y-0.5",
                  viewMode === "grid" ? "aspect-square" : "break-inside-avoid"
                )}
                onClick={() => setSelectedFile(img)}
              >
                <img
                  src={img.thumbnailUrl || ""}
                  alt={img.name}
                  className={cn(
                    "w-full object-cover transition-transform duration-300 group-hover:scale-105",
                    viewMode === "grid" ? "h-full" : "h-auto"
                  )}
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between">
                    <p className="text-white text-sm font-medium truncate">{img.name}</p>
                    <div className="flex gap-1.5">
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleFavorite(img.id); }}
                        className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
                      >
                        <Heart className={cn("w-4 h-4", favorites.has(img.id) ? "fill-red-500 text-red-500" : "text-white")} />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDownload(img); }}
                        className="p-1.5 rounded-full bg-black/40 hover:bg-black/60 transition-colors"
                      >
                        <Download className="w-4 h-4 text-white" />
                      </button>
                    </div>
                  </div>
                </div>
                {favorites.has(img.id) && (
                  <div className="absolute top-2 right-2">
                    <Heart className="w-4 h-4 fill-red-500 text-red-500 drop-shadow" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {nextPageToken && (
            <div className="text-center mt-6">
              <Button
                variant="outline"
                onClick={() => { setLoadingMore(true); loadContents(currentFolderId, nextPageToken); }}
                disabled={loadingMore}
                className="gap-2"
              >
                {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronDown className="w-4 h-4" />}
                Load More
              </Button>
            </div>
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
          {files.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); navigateLightbox("prev"); }}
              className="absolute left-4 top-1/2 -translate-y-1/2 z-10 p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-sm transition-colors"
            >
              <ChevronLeft className="w-6 h-6 text-white" />
            </button>
          )}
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
            {files.length > 1 && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 text-xs text-white/60 font-mono bg-black/40 backdrop-blur-sm px-3 py-1 rounded-full">
                {files.findIndex(f => f.id === selectedFile.id) + 1} / {files.length}
              </div>
            )}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-3">
              <Button size="sm" variant="secondary" onClick={() => toggleFavorite(selectedFile.id)} className="gap-1.5">
                <Heart className={cn("w-4 h-4", favorites.has(selectedFile.id) ? "fill-red-500 text-red-500" : "")} />
                {favorites.has(selectedFile.id) ? "Favorited" : "Favorite"}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleDownload(selectedFile)} className="gap-1.5">
                <Download className="w-4 h-4" /> Download
              </Button>
            </div>
            <button className="absolute top-2 right-2 text-white/80 hover:text-white p-2 rounded-full bg-black/30 hover:bg-black/50 transition-colors" onClick={() => setSelectedFile(null)}>
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const GalleryCard = ({ event, onClick }: { event: GalleryEvent; onClick: () => void }) => {
  const [imageCount, setImageCount] = useState<number | null>(null);

  useEffect(() => {
    const fetchCount = async () => {
      try {
        const { data } = await supabase.functions.invoke("google-drive-proxy", {
          body: { action: "list_contents", org_id: event.orgId, folder_id: event.folderId },
        });
        if (data) {
          const fileCount = (data.files || []).length;
          const folderCount = (data.subfolders || []).length;
          setImageCount(fileCount + folderCount);
        }
      } catch {
        // silent
      }
    };
    fetchCount();
  }, [event.folderId]);

  return (
    <button
      onClick={onClick}
      className="group relative overflow-hidden rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-lg transition-all text-left w-full"
    >
      <div className="aspect-[16/9] relative bg-muted">
        {event.coverUrl ? (
          <img
            src={event.coverUrl}
            alt={event.folderName}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-primary/5">
            <Images className="w-12 h-12 text-primary/30" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
      </div>
      <div className="p-4">
        <h3 className="text-base font-semibold text-foreground truncate">{event.folderName}</h3>
        <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Images className="w-3.5 h-3.5" />
            {imageCount !== null ? `${imageCount} items` : "Loading…"}
          </span>
          <span className="text-muted-foreground/50">·</span>
          <span>{event.tripName}</span>
        </div>
      </div>
    </button>
  );
};

const ClientGallery = () => {
  const { clientIds, loading: ctxLoading, orgMap, orgIds } = useClientPortal();
  const [galleries, setGalleries] = useState<GalleryEvent[]>([]);
  const [fetching, setFetching] = useState(true);
  const [activeGallery, setActiveGallery] = useState<GalleryEvent | null>(null);
  const multiOrg = orgIds.length > 1;

  useEffect(() => {
    if (ctxLoading || clientIds.length === 0) {
      if (!ctxLoading) setFetching(false);
      return;
    }

    const fetch = async () => {
      const { data: trips } = await supabase
        .from("trips")
        .select("id, name, org_id, client_id")
        .in("client_id", clientIds);

      if (!trips || trips.length === 0) { setFetching(false); return; }

      const tripIds = trips.map(t => t.id);

      const { data: folders } = await supabase
        .from("gallery_folders")
        .select("trip_id, folder_id, folder_name, org_id, cover_url")
        .in("trip_id", tripIds);

      if (!folders || folders.length === 0) { setFetching(false); return; }

      const result: GalleryEvent[] = folders.map(f => {
        const trip = trips.find(t => t.id === f.trip_id);
        return {
          tripId: f.trip_id,
          tripName: trip?.name || "Event",
          orgId: f.org_id,
          folderId: f.folder_id,
          folderName: f.folder_name || "Gallery",
          coverUrl: f.cover_url || undefined,
        };
      });

      setGalleries(result);
      setFetching(false);
    };
    fetch();
  }, [ctxLoading, clientIds]);

  if (ctxLoading || fetching) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (galleries.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Images className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">No Galleries Yet</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto">
          Your planner hasn't shared any photo galleries yet. Check back later!
        </p>
      </div>
    );
  }

  // Drilled-in view
  if (activeGallery) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => setActiveGallery(null)}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Galleries
        </button>
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
            <Images className="w-5 h-5 text-primary" />
            {activeGallery.folderName}
          </h2>
          <ClientGalleryViewer event={activeGallery} />
        </div>
      </div>
    );
  }

  // Gallery cards view
  const orgGrouped = orgIds.map(oid => ({
    orgId: oid,
    items: galleries.filter(g => g.orgId === oid),
  })).filter(g => g.items.length > 0);

  return (
    <div className="space-y-8">
      {orgGrouped.map(({ orgId, items }) => (
        <div key={orgId}>
          {multiOrg && <OrgSectionHeader org={orgMap[orgId]} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((ev) => (
              <GalleryCard
                key={`${ev.tripId}-${ev.folderId}`}
                event={ev}
                onClick={() => setActiveGallery(ev)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

export default ClientGallery;
