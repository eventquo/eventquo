import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Images, Upload, FolderOpen, ExternalLink, Grid3x3, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

// Placeholder gallery UI — will connect to Google Drive API
const PLACEHOLDER_IMAGES = [
  { id: "1", url: "https://images.unsplash.com/photo-1519741497674-611481863552?w=400&h=400&fit=crop", label: "Ceremony" },
  { id: "2", url: "https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=400&h=400&fit=crop", label: "First Dance" },
  { id: "3", url: "https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=400&h=400&fit=crop", label: "Portraits" },
  { id: "4", url: "https://images.unsplash.com/photo-1529634597503-139d3726fed5?w=400&h=400&fit=crop", label: "Details" },
  { id: "5", url: "https://images.unsplash.com/photo-1523438885200-e635ba2c371e?w=400&h=400&fit=crop", label: "Bouquet" },
  { id: "6", url: "https://images.unsplash.com/photo-1591604466107-ec97de577aff?w=400&h=400&fit=crop", label: "Getting Ready" },
];

const GallerySection = ({ tripId }: { tripId: string }) => {
  const [viewMode, setViewMode] = useState<"grid" | "masonry">("grid");
  const [connected, setConnected] = useState(false);

  if (!connected) {
    return (
      <div className="text-center py-16">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Images className="w-8 h-8 text-primary" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">Gallery</h3>
        <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-6">
          Connect your Google Drive to display a beautiful image gallery for your clients. Photos sync automatically from your shared folders.
        </p>
        <div className="flex items-center justify-center gap-3">
          <Button className="gap-2" onClick={() => setConnected(true)}>
            <FolderOpen className="w-4 h-4" /> Connect Google Drive
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => setConnected(true)}>
            <Upload className="w-4 h-4" /> Upload Manually
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground mt-4">Google Drive integration coming soon — preview with sample images below.</p>
        <Button variant="ghost" size="sm" className="mt-2 text-xs" onClick={() => setConnected(true)}>
          Preview with sample images →
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
            <Images className="w-5 h-5 text-primary" /> Gallery
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {PLACEHOLDER_IMAGES.length} photos · Preview mode
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border overflow-hidden">
            <button
              onClick={() => setViewMode("grid")}
              className={cn(
                "p-1.5 transition-colors",
                viewMode === "grid" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode("masonry")}
              className={cn(
                "p-1.5 transition-colors",
                viewMode === "masonry" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
              )}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5">
            <ExternalLink className="w-3.5 h-3.5" /> Open in Drive
          </Button>
        </div>
      </div>

      {/* Image Grid */}
      <div className={cn(
        viewMode === "grid"
          ? "grid grid-cols-2 sm:grid-cols-3 gap-3"
          : "columns-2 sm:columns-3 gap-3 space-y-3"
      )}>
        {PLACEHOLDER_IMAGES.map((img) => (
          <div
            key={img.id}
            className={cn(
              "group relative overflow-hidden rounded-xl border border-border/50 bg-muted cursor-pointer transition-all hover:shadow-lg hover:-translate-y-0.5",
              viewMode === "grid" ? "aspect-square" : "break-inside-avoid"
            )}
          >
            <img
              src={img.url}
              alt={img.label}
              className={cn(
                "w-full object-cover transition-transform duration-300 group-hover:scale-105",
                viewMode === "grid" ? "h-full" : "h-auto"
              )}
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
              <div className="absolute bottom-3 left-3">
                <p className="text-white text-sm font-medium">{img.label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default GallerySection;
