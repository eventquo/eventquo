import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Trash2 } from 'lucide-react';
import { Row } from './types';

interface RowEditorProps {
  row: Row;
  onUpdate: (updates: Partial<Row>) => void;
  onDelete: () => void;
}

const RowEditor = ({ row, onUpdate, onDelete }: RowEditorProps) => {
  const SectionLabel = ({ children }: { children: React.ReactNode }) => (
    <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mt-3 first:mt-0">{children}</label>
  );

  return (
    <div className="w-64 shrink-0 border-l border-border bg-muted/20 overflow-y-auto">
      <div className="px-4 py-4 border-b border-border flex items-center justify-between">
        <h3 className="font-sans font-semibold text-sm">Row Settings</h3>
        <button onClick={onDelete} className="p-1 text-muted-foreground hover:text-destructive transition-colors">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3 space-y-3">
        <SectionLabel>Background</SectionLabel>
        <div>
          <Label className="text-xs">Color</Label>
          <div className="flex gap-2 items-center">
            <input
              type="color"
              value={row.backgroundColor || '#ffffff'}
              onChange={(e) => onUpdate({ backgroundColor: e.target.value === '#ffffff' ? undefined : e.target.value })}
              className="w-8 h-8 rounded border border-input cursor-pointer"
            />
            <Input
              value={row.backgroundColor || ''}
              onChange={(e) => onUpdate({ backgroundColor: e.target.value || undefined })}
              placeholder="transparent"
              className="flex-1 text-xs"
            />
          </div>
          {row.backgroundColor && (
            <button
              type="button"
              onClick={() => onUpdate({ backgroundColor: undefined })}
              className="text-[11px] text-primary hover:underline mt-1"
            >
              Reset to transparent
            </button>
          )}
        </div>

        <SectionLabel>Padding</SectionLabel>
        <div>
          <Label className="text-xs">Top ({row.paddingTop ?? 16}px)</Label>
          <Slider
            min={0} max={80} step={2}
            value={[row.paddingTop ?? 16]}
            onValueChange={([v]) => onUpdate({ paddingTop: v })}
          />
        </div>
        <div>
          <Label className="text-xs">Bottom ({row.paddingBottom ?? 16}px)</Label>
          <Slider
            min={0} max={80} step={2}
            value={[row.paddingBottom ?? 16]}
            onValueChange={([v]) => onUpdate({ paddingBottom: v })}
          />
        </div>
        <div>
          <Label className="text-xs">Left ({row.paddingLeft ?? 24}px)</Label>
          <Slider
            min={0} max={80} step={2}
            value={[row.paddingLeft ?? 24]}
            onValueChange={([v]) => onUpdate({ paddingLeft: v })}
          />
        </div>
        <div>
          <Label className="text-xs">Right ({row.paddingRight ?? 24}px)</Label>
          <Slider
            min={0} max={80} step={2}
            value={[row.paddingRight ?? 24]}
            onValueChange={([v]) => onUpdate({ paddingRight: v })}
          />
        </div>

        <SectionLabel>Layout</SectionLabel>
        <div className="text-xs text-muted-foreground">
          {row.columns.length} column{row.columns.length > 1 ? 's' : ''} ({row.columns.map(c => c.span).join(' + ')} grid)
        </div>
      </div>
    </div>
  );
};

export default RowEditor;
