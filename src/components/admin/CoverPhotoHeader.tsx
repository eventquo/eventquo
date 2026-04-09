import { useState, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ImagePlus, X, Loader2, User, Move, DollarSign } from "lucide-react";

interface Trip {
  cover_photo_url?: string | null;
  profile_photo_url?: string | null;
  cover_photo_position?: number | null;
}

interface BudgetInfo {
  budget: number;
  spent: number;
  title?: string;
}

interface CoverPhotoHeaderProps {
  trip: Trip;
  uploadingCover: boolean;
  handleCoverPhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeCoverPhoto: () => void;
  handleProfilePhotoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeProfilePhoto: () => void;
  onPositionChange: (position: number) => Promise<void>;
  budgetInfo?: BudgetInfo | null;
}

const CoverPhotoHeader = ({
  trip,
  uploadingCover,
  handleCoverPhotoUpload,
  removeCoverPhoto,
  handleProfilePhotoUpload,
  removeProfilePhoto,
  onPositionChange,
  budgetInfo,
}: CoverPhotoHeaderProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ mouseY: number; startPosition: number } | null>(null);

  const position = dragPosition ?? (trip.cover_photo_position ?? 50);

  // Clear local override once the parent prop catches up
  useEffect(() => {
    if (dragPosition !== null && !isDragging && trip.cover_photo_position === Math.round(dragPosition)) {
      setDragPosition(null);
    }
  }, [trip.cover_photo_position, dragPosition, isDragging]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      mouseY: e.clientY,
      startPosition: dragPosition ?? (trip.cover_photo_position ?? 50),
    };
  }, [dragPosition, trip.cover_photo_position]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging || !containerRef.current || !dragStartRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const deltaY = e.clientY - dragStartRef.current.mouseY;
      const deltaPct = (deltaY / rect.height) * 100;
      const newPos = dragStartRef.current.startPosition + deltaPct;
      setDragPosition(Math.max(0, Math.min(100, newPos)));
    },
    [isDragging]
  );

  const handleMouseUp = useCallback(async () => {
    if (!isDragging) return;
    setIsDragging(false);
    if (dragPosition !== null) {
      const saved = Math.round(dragPosition);
      await onPositionChange(saved);
      // Only clear dragPosition after parent has had a chance to update the prop
      // We keep it so the image doesn't snap back to the old trip.cover_photo_position
    }
  }, [isDragging, dragPosition, onPositionChange]);

  return (
    <div className="relative mb-6 rounded-xl overflow-visible border bg-card group">
      {/* Cover photo area */}
      {trip.cover_photo_url ? (
        <div
          ref={containerRef}
          className="relative h-36 sm:h-52 rounded-t-xl overflow-hidden cursor-grab active:cursor-grabbing select-none"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <img
            src={trip.cover_photo_url}
            alt="Cover"
            className="absolute inset-0 w-full h-[200%] object-cover pointer-events-none"
            style={{ objectPosition: `center ${position}%` }}
            draggable={false}
          />
          <div className="absolute inset-0 bg-black/10 group-hover:bg-black/30 transition-colors" />

          {/* Reposition hint */}
          <div className="absolute top-3 left-3 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            <span className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded-md bg-background/80 text-foreground backdrop-blur-sm shadow-sm">
              <Move className="w-3 h-3" /> Drag to reposition
            </span>
          </div>

          {/* Action buttons */}
          <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <label className="cursor-pointer">
              <span className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-md bg-background/90 text-foreground hover:bg-background transition-colors shadow-sm backdrop-blur-sm">
                {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />} Change Cover
              </span>
              <input type="file" accept="image/*" className="hidden" onChange={handleCoverPhotoUpload} disabled={uploadingCover} />
            </label>
            <Button size="sm" variant="destructive" onClick={removeCoverPhoto} className="h-8 text-xs gap-1.5">
              <X className="w-3.5 h-3.5" /> Remove
            </Button>
          </div>
        </div>
      ) : (
        <label className="cursor-pointer flex items-center justify-center gap-2 h-28 sm:h-40 bg-muted/40 hover:bg-muted/60 transition-colors text-muted-foreground rounded-t-xl border-b border-border/50">
          {uploadingCover ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
          <span className="text-sm font-sans">Upload Cover Photo</span>
          <input type="file" accept="image/*" className="hidden" onChange={handleCoverPhotoUpload} disabled={uploadingCover} />
        </label>
      )}

      {/* Profile photo + budget bar area */}
      <div className="relative h-10 sm:h-12">
        <div className="absolute -top-10 sm:-top-12 left-4 sm:left-6 z-10">
          <div className="relative group/profile">
            {trip.profile_photo_url ? (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-4 border-background shadow-lg overflow-hidden bg-muted">
                <img src={trip.profile_photo_url} alt="Profile" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full border-4 border-background shadow-lg bg-muted/80 flex items-center justify-center">
                <User className="w-8 h-8 text-muted-foreground/60" />
              </div>
            )}
            <label className="absolute inset-0 flex items-center justify-center rounded-full cursor-pointer opacity-0 group-hover/profile:opacity-100 transition-opacity bg-black/40">
              {uploadingCover ? (
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              ) : (
                <ImagePlus className="w-5 h-5 text-white" />
              )}
              <input type="file" accept="image/*" className="hidden" onChange={handleProfilePhotoUpload} disabled={uploadingCover} />
            </label>
            {trip.profile_photo_url && (
              <button
                onClick={removeProfilePhoto}
                className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover/profile:opacity-100 transition-opacity shadow-sm"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Budget tracking bar in the white space */}
        {budgetInfo && (() => {
          const pct = budgetInfo.budget > 0 ? Math.min((budgetInfo.spent / budgetInfo.budget) * 100, 100) : 0;
          const isOver = budgetInfo.spent > budgetInfo.budget;
          const remaining = budgetInfo.budget - budgetInfo.spent;
          return (
            <div className="ml-28 sm:ml-36 mr-3 sm:mr-4 flex items-center gap-2 sm:gap-4 h-full">
              <DollarSign className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap hidden sm:inline">{budgetInfo.title || "Budget"}</span>
              <div className="flex-1 min-w-0">
                <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${isOver ? 'bg-destructive' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="text-xs font-semibold text-foreground">
                  {pct.toFixed(0)}%
                </span>
                <span className="text-xs text-muted-foreground hidden sm:inline">·</span>
                <span className={`text-xs font-semibold hidden sm:inline ${isOver ? 'text-destructive' : 'text-primary'}`}>
                  ${Math.abs(remaining).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} {isOver ? 'over' : 'left'}
                </span>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};

export default CoverPhotoHeader;
