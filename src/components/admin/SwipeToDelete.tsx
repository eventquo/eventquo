import { useRef, useState, useCallback } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface SwipeToDeleteProps {
  children: React.ReactNode;
  onDelete: () => void;
  className?: string;
}

const THRESHOLD = 80;

const SwipeToDelete = ({ children, onDelete, className }: SwipeToDeleteProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);
  const [offset, setOffset] = useState(0);
  const [swiping, setSwiping] = useState(false);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    currentXRef.current = 0;
    setSwiping(true);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!swiping) return;
    const diff = startXRef.current - e.touches[0].clientX;
    currentXRef.current = diff;
    // Only allow swiping left (positive diff), cap at 120
    const clamped = Math.max(0, Math.min(diff, 120));
    setOffset(clamped);
  }, [swiping]);

  const handleTouchEnd = useCallback(() => {
    setSwiping(false);
    if (currentXRef.current >= THRESHOLD) {
      // Swipe past threshold → show full delete, then trigger
      setOffset(120);
      setTimeout(() => {
        onDelete();
        setOffset(0);
      }, 200);
    } else {
      setOffset(0);
    }
  }, [onDelete]);

  const progress = Math.min(offset / THRESHOLD, 1);

  return (
    <div ref={containerRef} className={cn("relative overflow-hidden", className)}>
      {/* Delete background */}
      <div
        className="absolute inset-y-0 right-0 flex items-center justify-center bg-destructive text-destructive-foreground transition-opacity"
        style={{ width: Math.max(offset, 0), opacity: progress }}
      >
        <Trash2 className="w-5 h-5" style={{ transform: `scale(${0.5 + progress * 0.5})` }} />
      </div>

      {/* Foreground content */}
      <div
        className="relative bg-card"
        style={{
          transform: `translateX(-${offset}px)`,
          transition: swiping ? "none" : "transform 0.2s ease-out",
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {children}
      </div>
    </div>
  );
};

export default SwipeToDelete;
