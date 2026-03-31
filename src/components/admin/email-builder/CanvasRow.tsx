import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { ChevronUp, ChevronDown, Trash2, Plus, Settings } from 'lucide-react';
import { Row, Block, BlockProps } from './types';
import CanvasBlock from './CanvasBlock';

interface CanvasRowProps {
  row: Row;
  selectedBlockId: string | null;
  isSelectedRow: boolean;
  onSelectBlock: (id: string) => void;
  onSelectRow: () => void;
  onDeleteBlock: (colId: string, blockId: string) => void;
  onUpdateBlock?: (blockId: string, props: Partial<BlockProps>) => void;
  onDeleteRow: () => void;
  onMoveRow: (dir: 'up' | 'down') => void;
  isFirst: boolean;
  isLast: boolean;
}

function ColumnDropZone({
  columnId,
  blocks,
  selectedBlockId,
  onSelectBlock,
  onDeleteBlock,
  onUpdateBlock,
  colSpan,
}: {
  columnId: string;
  blocks: Block[];
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
  onDeleteBlock: (blockId: string) => void;
  onUpdateBlock?: (blockId: string, props: Partial<BlockProps>) => void;
  colSpan: number;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId });

  return (
    <div
      ref={setNodeRef}
      style={{ width: `${(colSpan / 12) * 100}%` }}
      className={`transition-colors min-h-[48px] ${
        isOver ? 'bg-primary/5 ring-1 ring-primary/30 ring-inset rounded-sm' : ''
      }`}
    >
      <SortableContext items={blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1 p-1">
          {blocks.length === 0 && !isOver && (
            <div className="flex items-center justify-center h-10 border border-dashed border-border rounded-sm text-[11px] text-muted-foreground">
              <Plus className="w-3 h-3 mr-1" /> Drop blocks here
            </div>
          )}
          {blocks.map((block) => (
            <CanvasBlock
              key={block.id}
              block={block}
              isSelected={selectedBlockId === block.id}
              onSelect={() => onSelectBlock(block.id)}
              onDelete={() => onDeleteBlock(block.id)}
              onUpdate={(props) => onUpdateBlock?.(block.id, props)}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

const CanvasRow = ({
  row,
  selectedBlockId,
  isSelectedRow,
  onSelectBlock,
  onSelectRow,
  onDeleteBlock,
  onUpdateBlock,
  onDeleteRow,
  onMoveRow,
  isFirst,
  isLast,
}: CanvasRowProps) => {
  return (
    <div
      className={`group/row relative rounded-md border transition-shadow hover:shadow-sm ${
        isSelectedRow ? 'border-primary ring-1 ring-primary/30' : 'border-border'
      }`}
      style={{
        backgroundColor: row.backgroundColor || 'transparent',
        padding: `${row.paddingTop ?? 16}px ${row.paddingRight ?? 24}px ${row.paddingBottom ?? 16}px ${row.paddingLeft ?? 24}px`,
      }}
    >
      {/* Row toolbar - always visible on hover, top-left */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 opacity-0 group-hover/row:opacity-100 transition-opacity z-10 flex items-center gap-0.5 bg-background border border-border rounded-md shadow-sm px-1 py-0.5">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onMoveRow('up'); }}
          disabled={isFirst}
          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
          title="Move row up"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onMoveRow('down'); }}
          disabled={isLast}
          className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
          title="Move row down"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-border mx-0.5" />
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onSelectRow(); }}
          className={`p-1 transition-colors ${isSelectedRow ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
          title="Row settings"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDeleteRow(); }}
          className="p-1 text-muted-foreground hover:text-destructive transition-colors"
          title="Delete row"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Columns */}
      <div className="flex gap-1">
        {row.columns.map((col) => (
          <ColumnDropZone
            key={col.id}
            columnId={col.id}
            colSpan={col.span}
            blocks={col.blocks}
            selectedBlockId={selectedBlockId}
            onSelectBlock={onSelectBlock}
            onDeleteBlock={(blockId) => onDeleteBlock(col.id, blockId)}
            onUpdateBlock={onUpdateBlock}
          />
        ))}
      </div>
    </div>
  );
};

export default CanvasRow;
