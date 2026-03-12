import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface VendorRatingStarsProps {
  rating: number;
  onChange?: (rating: number) => void;
  size?: "sm" | "md";
  readonly?: boolean;
}

const VendorRatingStars = ({ rating, onChange, size = "md", readonly = false }: VendorRatingStarsProps) => {
  const [hovered, setHovered] = useState(0);
  const starSize = size === "sm" ? "w-3.5 h-3.5" : "w-5 h-5";

  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= (hovered || rating);
        return (
          <button
            key={star}
            type="button"
            disabled={readonly}
            className={cn(
              "transition-colors",
              readonly ? "cursor-default" : "cursor-pointer hover:scale-110 transition-transform"
            )}
            onMouseEnter={() => !readonly && setHovered(star)}
            onMouseLeave={() => !readonly && setHovered(0)}
            onClick={() => onChange?.(star)}
          >
            <Star
              className={cn(
                starSize,
                filled ? "text-yellow-500 fill-yellow-500" : "text-muted-foreground/30"
              )}
            />
          </button>
        );
      })}
    </div>
  );
};

export default VendorRatingStars;
