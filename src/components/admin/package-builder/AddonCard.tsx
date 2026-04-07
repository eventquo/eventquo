import { GripVertical, Pencil, ImageIcon, Eye, Sparkles } from "lucide-react";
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

const AddonCard = ({ item, onEdit, onToggleActive, dragHandleProps }: Props) => {
  const [flipped, setFlipped] = useState(false);

  return (
    <div className={`group relative rounded-lg border border-border bg-card shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden ${!item.is_active ? "opacity-50" : ""}`}>
      <div className="flex">
        {/* Compact image */}
        <div className="w-24 shrink-0 bg-muted/30 flex items-center justify-center border-r border-border/50">
          {item.image_url ? (
            <img src={item.image_url} alt={item.label} className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className="w-5 h-5 text-muted-foreground/30" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 p-4 min-w-0">
          {!flipped ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button {...dragHandleProps} className="cursor-grab text-muted-foreground/40 hover:text-muted-foreground shrink-0 touch-none">
                    <GripVertical className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h4 className="font-medium text-sm text-foreground truncate">{item.label}</h4>
                    {item.has_quantity && item.unit_label && (
                      <span className="text-[10px] text-muted-foreground">{item.unit_label}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold text-foreground">
                    ${Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {item.teaser_text && (
                <p className="text-[11px] text-muted-foreground italic mt-1.5 line-clamp-1">"{item.teaser_text}"</p>
              )}

              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-1.5">
                  {item.show_on_itinerary && (
                    <Badge variant="secondary" className="text-[9px] gap-1 px-1.5 py-0">
                      <Sparkles className="w-2.5 h-2.5" /> Upsell
                    </Badge>
                  )}
                  {item.suggested_slot && (
                    <Badge variant="outline" className="text-[9px] px-1.5 py-0">{item.suggested_slot}</Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {item.show_on_itinerary && (
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" onClick={() => setFlipped(true)}>
                      <Eye className="w-3 h-3" />
                    </Button>
                  )}
                  <Switch checked={item.is_active} onCheckedChange={() => onToggleActive(item.id, item.is_active)} />
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" onClick={() => onEdit(item)}>
                    <Pencil className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="text-[10px] uppercase tracking-wider">Client Preview</Badge>
                <Button variant="ghost" size="sm" className="h-5 text-[10px]" onClick={() => setFlipped(false)}>Back</Button>
              </div>
              <h4 className="font-medium text-sm">{item.label}</h4>
              {item.teaser_text && <p className="text-xs text-muted-foreground italic">"{item.teaser_text}"</p>}
              {item.suggested_slot && <Badge variant="secondary" className="text-[10px]">Best for: {item.suggested_slot}</Badge>}
              <p className="text-base font-bold">${Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AddonCard;
