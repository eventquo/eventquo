import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Type, Heading1, Image, MousePointerClick, Minus, MoveVertical,
  ImageIcon, Share2, LayoutGrid, Columns2, Columns3, PenLine,
} from 'lucide-react';
import { BlockType } from './types';

const BLOCK_ITEMS: { type: BlockType; label: string; icon: React.ReactNode }[] = [
  { type: 'heading', label: 'Heading', icon: <Heading1 className="w-4 h-4" /> },
  { type: 'text', label: 'Text', icon: <Type className="w-4 h-4" /> },
  { type: 'image', label: 'Image', icon: <Image className="w-4 h-4" /> },
  { type: 'button', label: 'Button', icon: <MousePointerClick className="w-4 h-4" /> },
  { type: 'divider', label: 'Divider', icon: <Minus className="w-4 h-4" /> },
  { type: 'spacer', label: 'Spacer', icon: <MoveVertical className="w-4 h-4" /> },
  { type: 'logo', label: 'Logo', icon: <ImageIcon className="w-4 h-4" /> },
  { type: 'social', label: 'Social', icon: <Share2 className="w-4 h-4" /> },
  { type: 'signature', label: 'Signature', icon: <PenLine className="w-4 h-4" /> },
];

const ROW_LAYOUTS: { cols: 1 | 2 | 3; label: string; icon: React.ReactNode }[] = [
  { cols: 1, label: '1 Column', icon: <LayoutGrid className="w-4 h-4" /> },
  { cols: 2, label: '2 Columns', icon: <Columns2 className="w-4 h-4" /> },
  { cols: 3, label: '3 Columns', icon: <Columns3 className="w-4 h-4" /> },
];

function DraggableBlockItem({ type, label, icon }: { type: BlockType; label: string; icon: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `palette-${type}`,
    data: { origin: 'palette', blockType: type },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className="flex items-center gap-2.5 px-3 py-2 rounded-md border border-border bg-background hover:bg-muted/60 cursor-grab active:cursor-grabbing transition-colors text-sm font-medium text-foreground"
    >
      <span className="text-muted-foreground">{icon}</span>
      {label}
    </div>
  );
}

interface BlockPaletteProps {
  onAddRow: (cols: 1 | 2 | 3) => void;
}

const BlockPalette = ({ onAddRow }: BlockPaletteProps) => {
  return (
    <div className="w-56 shrink-0 border-r border-border bg-muted/20 overflow-y-auto flex flex-col">
      <div className="px-4 pt-4 pb-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Content Blocks</h3>
        <div className="space-y-1.5">
          {BLOCK_ITEMS.map((item) => (
            <DraggableBlockItem key={item.type} {...item} />
          ))}
        </div>
      </div>

      <div className="px-4 pt-4 pb-4">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Row Layouts</h3>
        <div className="space-y-1.5">
          {ROW_LAYOUTS.map((layout) => (
            <button
              key={layout.cols}
              type="button"
              onClick={() => onAddRow(layout.cols)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md border border-border bg-background hover:bg-muted/60 transition-colors text-sm font-medium text-foreground text-left"
            >
              <span className="text-muted-foreground">{layout.icon}</span>
              {layout.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default BlockPalette;
