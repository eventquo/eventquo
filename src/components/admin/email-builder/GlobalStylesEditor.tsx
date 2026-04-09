import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EMAIL_SAFE_FONTS, GlobalStyles } from './types';

interface GlobalStylesEditorProps {
  styles: GlobalStyles;
  onChange: (updates: Partial<GlobalStyles>) => void;
}

const GlobalStylesEditor = ({ styles, onChange }: GlobalStylesEditorProps) => {
  return (
    <div className="flex items-center gap-4 px-4 py-2.5 border-b border-border bg-muted/30 flex-wrap">
      <div className="flex items-center gap-2">
        <Label className="text-xs whitespace-nowrap">Background</Label>
        <input
          type="color"
          value={styles.backgroundColor}
          onChange={(e) => onChange({ backgroundColor: e.target.value })}
          className="w-7 h-7 rounded border border-input cursor-pointer"
        />
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs whitespace-nowrap">Content BG</Label>
        <input
          type="color"
          value={styles.contentBackgroundColor}
          onChange={(e) => onChange({ contentBackgroundColor: e.target.value })}
          className="w-7 h-7 rounded border border-input cursor-pointer"
        />
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs whitespace-nowrap">Width</Label>
        <Input
          type="number"
          min={400}
          max={800}
          value={styles.contentWidth}
          onChange={(e) => onChange({ contentWidth: +e.target.value })}
          className="w-20 h-8 text-xs"
        />
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs whitespace-nowrap">Radius</Label>
        <Slider
          min={0}
          max={24}
          step={1}
          value={[styles.borderRadius]}
          onValueChange={([v]) => onChange({ borderRadius: v })}
          className="w-20"
        />
        <span className="text-xs text-muted-foreground w-6">{styles.borderRadius}</span>
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs whitespace-nowrap">Border</Label>
        <Slider
          min={0}
          max={4}
          step={1}
          value={[styles.contentBorderWidth ?? 0]}
          onValueChange={([v]) => onChange({ contentBorderWidth: v })}
          className="w-16"
        />
        <span className="text-xs text-muted-foreground w-6">{styles.contentBorderWidth ?? 0}px</span>
        {(styles.contentBorderWidth ?? 0) > 0 && (
          <input
            type="color"
            value={styles.contentBorderColor || '#e0e0e0'}
            onChange={(e) => onChange({ contentBorderColor: e.target.value })}
            className="w-7 h-7 rounded border border-input cursor-pointer"
          />
        )}
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs whitespace-nowrap">Font</Label>
        <Select value={styles.fontFamily} onValueChange={(v) => onChange({ fontFamily: v })}>
          <SelectTrigger className="h-8 text-xs w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EMAIL_SAFE_FONTS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
};

export default GlobalStylesEditor;
