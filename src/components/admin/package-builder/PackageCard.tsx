import { GripVertical, Pencil, Star, ImageIcon, Eye } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LineItem } from "./types";
import { useState } from "react";

interface Props {
  item: LineItem;
  onEdit: (item: LineItem) => void;
  onToggleActive: (id: string, isActive: boolean) => void;
  dragHandleProps?: Record<string, any>;
}

const PackageCard = ({ item, onEdit, onToggleActive, dragHandleProps }: Props) => {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className={`group relative rounded-xl border border-border bg-card shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden ${!item.is_active ? "opacity-50" : ""}`}>
      {item.is_popular && (
        <div className="absolute top-3 right-3 z-10">
          <Badge className="bg-amber-500/90 text-white border-0 gap-1 text-[10px] font-semibold uppercase tracking-wider">
            <Star className="w-3 h-3 fill-current" /> Popular
          </Badge>
        </div>
      )}

      {/* Image area */}
      <div className="h-36 bg-muted/40 flex items-center justify-center border-b border-border/50 relative overflow-hidden">
        {item.image_url ? (
          <img src={item.image_url} alt={item.label} className="w-full h-full object-cover" />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-muted-foreground/40">
            <ImageIcon className="w-8 h-8" />
            <span className="text-[10px] uppercase tracking-wider font-medium">Add Photo</span>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-5">
        {!flipped ? (
          <>
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <button {...dragHandleProps} className="cursor-grab text-muted-foreground/40 hover:text-muted-foreground shrink-0 touch-none">
                  <GripVertical className="w-4 h-4" />
                </button>
                <h3 className="font-semibold text-foreground text-base truncate">{item.label}</h3>
              </div>
            </div>

            {item.description && (
              <p className="text-xs text-muted-foreground line-clamp-2 mb-4 leading-relaxed">{item.description}</p>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-border/50">
              <span className="text-xl font-bold text-foreground tracking-tight">
                ${Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </span>
              <div className="flex items-center gap-2">
                {item.show_on_itinerary && (
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => setFlipped(true)}>
                    <Eye className="w-3.5 h-3.5" />
                  </Button>
                )}
                <Switch checked={item.is_active} onCheckedChange={() => onToggleActive(item.id, item.is_active)} />
                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => onEdit(item)}>
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </>
        ) : (
          /* Preview / flipped view */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Badge variant="outline" className="text-[10px] uppercase tracking-wider">Client Preview</Badge>
              <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={() => setFlipped(false)}>Back</Button>
            </div>
            <h4 className="font-semibold text-sm">{item.label}</h4>
            {item.teaser_text && <p className="text-xs text-muted-foreground italic leading-relaxed">"{item.teaser_text}"</p>}
            {item.suggested_slot && (
              <Badge variant="secondary" className="text-[10px]">Suggested: {item.suggested_slot}</Badge>
            )}
            <p className="text-lg font-bold">${Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PackageCard;
