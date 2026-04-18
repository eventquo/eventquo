import { useState, useRef } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Type, Heading1, Image, MousePointerClick, Minus, MoveVertical,
  ImageIcon, Share2, LayoutGrid, Columns2, Columns3, PenLine, Code, Upload,
} from 'lucide-react';
import { BlockType } from './types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import HtmlTagHelper from './HtmlTagHelper';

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
  onImportHtml?: (html: string) => void;
}

const BlockPalette = ({ onAddRow, onImportHtml }: BlockPaletteProps) => {
  const [showImport, setShowImport] = useState(false);
  const [pastedHtml, setPastedHtml] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.endsWith('.html') && !file.name.endsWith('.htm')) {
      toast.error('Please upload an HTML file');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      if (content) setPastedHtml(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImport = () => {
    if (!pastedHtml.trim()) {
      toast.error('Please paste or upload HTML first');
      return;
    }
    onImportHtml?.(pastedHtml.trim());
    setPastedHtml('');
    setShowImport(false);
    toast.success('HTML imported successfully');
  };

  return (
    <>
      <div className="w-56 shrink-0 border-r border-border bg-muted/20 overflow-y-auto flex flex-col">
        <div className="px-4 pt-4 pb-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Content Blocks</h3>
          <div className="space-y-1.5">
            {BLOCK_ITEMS.map((item) => (
              <DraggableBlockItem key={item.type} {...item} />
            ))}
          </div>
        </div>

        <div className="px-4 pt-4 pb-2">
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

        <div className="px-4 pt-4 pb-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Import</h3>
          <button
            type="button"
            onClick={() => setShowImport(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md border border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 transition-colors text-sm font-medium text-primary text-left"
          >
            <Code className="w-4 h-4" />
            Import HTML
          </button>
          <p className="text-[10px] text-muted-foreground mt-1.5 px-1">Paste or upload HTML from Canva, Mailchimp, etc.</p>
        </div>
      </div>

      <Dialog open={showImport} onOpenChange={setShowImport}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import HTML Design</DialogTitle>
          </DialogHeader>
          <Tabs defaultValue="paste" className="w-full">
            <TabsList className="w-full">
              <TabsTrigger value="paste" className="flex-1 gap-1.5">
                <Code className="w-3.5 h-3.5" /> Paste HTML
              </TabsTrigger>
              <TabsTrigger value="upload" className="flex-1 gap-1.5">
                <Upload className="w-3.5 h-3.5" /> Upload File
              </TabsTrigger>
            </TabsList>
            <TabsContent value="paste" className="mt-3">
              <Textarea
                value={pastedHtml}
                onChange={(e) => setPastedHtml(e.target.value)}
                placeholder="Paste your HTML code here...&#10;&#10;In Canva: Share → More → Get embed code → Copy the HTML"
                className="min-h-[260px] font-mono text-xs"
              />
              <HtmlTagHelper />
            </TabsContent>
            <TabsContent value="upload" className="mt-3">
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center">
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground mb-3">Upload an HTML file exported from Canva or any email design tool</p>
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
                  Choose HTML File
                </Button>
                <input ref={fileRef} type="file" accept=".html,.htm" onChange={handleFileUpload} className="hidden" />
              </div>
              {pastedHtml && (
                <div className="mt-3 p-2 bg-muted/40 rounded text-xs text-muted-foreground">
                  ✓ HTML loaded ({Math.round(pastedHtml.length / 1024)}KB)
                </div>
              )}
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => { setShowImport(false); setPastedHtml(''); }}>
              Cancel
            </Button>
            <Button type="button" onClick={handleImport} disabled={!pastedHtml.trim()}>
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default BlockPalette;
