import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Eye, EyeOff, Trash2, Minus, Plus, Pencil, Monitor, Smartphone } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import type { DashboardCardLayout } from "@/hooks/useDashboardLayout";

interface Props {
  card: DashboardCardLayout;
  isEditing: boolean;
  onSetColSpan: (key: string, colSpan: number) => void;
  onSetMobileColSpan: (key: string, mobileColSpan: number) => void;
  onToggleVisibility: (key: string) => void;
  onRemoveCard: (key: string) => void;
  onEditCard?: (card: DashboardCardLayout) => void;
  children: React.ReactNode;
}

const BUILTIN_LABELS: Record<string, string> = {
  stat_cards: "Stat Cards",
  usage_limits: "Usage Limits",
  monthly_earnings: "Monthly Earnings",
  contact_pipeline: "Contact Pipeline",
  upcoming_events: "Upcoming Events",
  recent_contacts: "Recent Contacts",
  quick_links: "Quick Links",
  tasks: "Tasks",
  email_activity: "Email Activity",
};

const DashboardEditableWidget = ({ card, isEditing, onSetColSpan, onSetMobileColSpan, onToggleVisibility, onRemoveCard, onEditCard, children }: Props) => {
  const isMobile = useIsMobile();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: card.key, disabled: !isEditing });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const label = card.widget?.label || BUILTIN_LABELS[card.key] || card.key;
  const isCustom = card.key.startsWith("custom_");

  if (!isEditing) {
    return <>{children}</>;
  }

  // On mobile: control mobileColSpan (1 or 2 out of 2)
  // On desktop: control colSpan (1-4 out of 4)
  const currentSpan = isMobile ? (card.mobileColSpan ?? 2) : card.colSpan;
  const maxSpan = isMobile ? 2 : 4;
  const spanLabel = isMobile ? `${currentSpan}/2` : `${currentSpan}/4`;

  const handleShrink = () => {
    if (isMobile) {
      onSetMobileColSpan(card.key, Math.max(1, currentSpan - 1));
    } else {
      onSetColSpan(card.key, Math.max(1, currentSpan - 1));
    }
  };

  const handleExpand = () => {
    if (isMobile) {
      onSetMobileColSpan(card.key, Math.min(2, currentSpan + 1));
    } else {
      onSetColSpan(card.key, Math.min(4, currentSpan + 1));
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative group rounded-xl ring-2 ring-dashed transition-all ${
        isDragging ? "ring-primary z-50 shadow-xl" : "ring-primary/30 hover:ring-primary/60"
      }`}
    >
      {/* Edit overlay toolbar */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 bg-card border rounded-full px-2 py-1 shadow-md touch-none">
        {/* Drag handle */}
        <button
          {...attributes}
          {...listeners}
          className="p-1 text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing transition-colors"
          title="Drag to reorder"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-border mx-0.5" />

        {/* Device indicator */}
        {isMobile ? (
          <Smartphone className="w-3 h-3 text-muted-foreground/50" />
        ) : (
          <Monitor className="w-3 h-3 text-muted-foreground/50" />
        )}

        {/* Resize controls */}
        <button
          onClick={handleShrink}
          disabled={currentSpan <= 1}
          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
          title="Shrink"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="text-[10px] font-bold text-muted-foreground min-w-[2rem] text-center">
          {spanLabel}
        </span>
        <button
          onClick={handleExpand}
          disabled={currentSpan >= maxSpan}
          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
          title="Expand"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-4 bg-border mx-0.5" />

        {/* Visibility toggle */}
        <button
          onClick={() => onToggleVisibility(card.key)}
          className="p-1 text-muted-foreground hover:text-foreground transition-colors"
          title={card.visible ? "Hide widget" : "Show widget"}
        >
          {card.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        </button>

        {/* Edit (custom only) */}
        {isCustom && onEditCard && (
          <button
            onClick={() => onEditCard(card)}
            className="p-1 text-muted-foreground hover:text-primary transition-colors"
            title="Edit widget"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Delete (custom only) */}
        {isCustom && (
          <button
            onClick={() => onRemoveCard(card.key)}
            className="p-1 text-muted-foreground hover:text-destructive transition-colors"
            title="Remove widget"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Label badge */}
      <div className="absolute -top-3 left-3 z-10 bg-primary text-primary-foreground text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full shadow-sm">
        {label}
      </div>

      {/* Widget content — dimmed if hidden */}
      <div className={`pointer-events-none select-none ${!card.visible ? "opacity-30" : ""}`}>
        {children}
      </div>
    </div>
  );
};

export default DashboardEditableWidget;
