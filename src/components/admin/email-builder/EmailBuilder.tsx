import { useState, useCallback } from 'react';
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, useSensor, useSensors, pointerWithin, rectIntersection, CollisionDetection } from '@dnd-kit/core';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Eye, EyeOff, Save, Loader2, Plus, Sparkles } from 'lucide-react';
import AiTemplateGeneratorDialog from './AiTemplateGeneratorDialog';
import { EmailTemplateData, Block, BlockType, BlockProps } from './types';
import { createBlock, createRow, createDefaultTemplate } from './defaults';
import BlockPalette from './BlockPalette';
import CanvasRow from './CanvasRow';
import BlockEditor from './BlockEditor';
import RowEditor from './RowEditor';
import GlobalStylesEditor from './GlobalStylesEditor';
import EmailPreview from './EmailPreview';
import { renderToHtml } from './renderToHtml';
import eqLogo from '@/assets/logo-dark-long.png';

interface EmailBuilderProps {
  initialData?: EmailTemplateData | null;
  templateName: string;
  templateSubject: string;
  onSave: (data: { name: string; subject: string; body: string; builderData: EmailTemplateData }) => Promise<void>;
  onClose: () => void;
  saving: boolean;
}

const EmailBuilder = ({ initialData, templateName, templateSubject, onSave, onClose, saving }: EmailBuilderProps) => {
  const [template, setTemplate] = useState<EmailTemplateData>(initialData || createDefaultTemplate());
  const [name, setName] = useState(templateName);
  const [subject, setSubject] = useState(templateSubject);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showAiDialog, setShowAiDialog] = useState(false);

  const handleSelectBlock = (id: string) => {
    setSelectedBlockId(id);
    setSelectedRowId(null);
  };

  const handleSelectRow = (rowId: string) => {
    setSelectedRowId(rowId);
    setSelectedBlockId(null);
  };

  const handleUpdateRow = (rowId: string, updates: Partial<import('./types').Row>) => {
    updateTemplate((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, ...updates } : r)),
    }));
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Find a block by ID across all rows/columns
  const findBlock = useCallback((blockId: string): { block: Block; rowIdx: number; colIdx: number; blockIdx: number } | null => {
    for (let ri = 0; ri < template.rows.length; ri++) {
      for (let ci = 0; ci < template.rows[ri].columns.length; ci++) {
        const bi = template.rows[ri].columns[ci].blocks.findIndex((b) => b.id === blockId);
        if (bi >= 0) return { block: template.rows[ri].columns[ci].blocks[bi], rowIdx: ri, colIdx: ci, blockIdx: bi };
      }
    }
    return null;
  }, [template]);

  // Find column index by column ID
  const findColumn = useCallback((colId: string): { rowIdx: number; colIdx: number } | null => {
    for (let ri = 0; ri < template.rows.length; ri++) {
      const ci = template.rows[ri].columns.findIndex((c) => c.id === colId);
      if (ci >= 0) return { rowIdx: ri, colIdx: ci };
    }
    return null;
  }, [template]);

  const updateTemplate = (updater: (prev: EmailTemplateData) => EmailTemplateData) => {
    setTemplate((prev) => updater(prev));
  };

  // Add row
  const handleAddRow = (cols: 1 | 2 | 3) => {
    updateTemplate((prev) => ({ ...prev, rows: [...prev.rows, createRow(cols)] }));
  };

  // Delete row
  const handleDeleteRow = (rowIdx: number) => {
    updateTemplate((prev) => ({ ...prev, rows: prev.rows.filter((_, i) => i !== rowIdx) }));
    setSelectedBlockId(null);
  };

  // Move row
  const handleMoveRow = (rowIdx: number, dir: 'up' | 'down') => {
    const targetIdx = dir === 'up' ? rowIdx - 1 : rowIdx + 1;
    updateTemplate((prev) => {
      const rows = [...prev.rows];
      [rows[rowIdx], rows[targetIdx]] = [rows[targetIdx], rows[rowIdx]];
      return { ...prev, rows };
    });
  };

  // Delete block
  const handleDeleteBlock = (colId: string, blockId: string) => {
    const loc = findColumn(colId);
    if (!loc) return;
    updateTemplate((prev) => {
      const rows = [...prev.rows];
      const cols = [...rows[loc.rowIdx].columns];
      cols[loc.colIdx] = { ...cols[loc.colIdx], blocks: cols[loc.colIdx].blocks.filter((b) => b.id !== blockId) };
      rows[loc.rowIdx] = { ...rows[loc.rowIdx], columns: cols };
      return { ...prev, rows };
    });
    if (selectedBlockId === blockId) setSelectedBlockId(null);
  };

  // Update block props
  const handleUpdateBlock = (blockId: string, props: Partial<BlockProps>) => {
    updateTemplate((prev) => {
      const rows = prev.rows.map((row) => ({
        ...row,
        columns: row.columns.map((col) => ({
          ...col,
          blocks: col.blocks.map((b) => (b.id === blockId ? { ...b, props: { ...b.props, ...props } } : b)),
        })),
      }));
      return { ...prev, rows };
    });
  };

  // DnD handlers
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;

    const activeData = active.data.current;

    // Dropping from palette
    if (activeData?.origin === 'palette') {
      const blockType = activeData.blockType as BlockType;
      const newBlock = createBlock(blockType);

      // Determine target column
      let targetColId = over.id as string;

      // If dropped on a block, find its column
      const overBlock = findBlock(over.id as string);
      if (overBlock) {
        targetColId = template.rows[overBlock.rowIdx].columns[overBlock.colIdx].id;
      }

      const colLoc = findColumn(targetColId);
      if (colLoc) {
        updateTemplate((prev) => {
          const rows = [...prev.rows];
          const cols = [...rows[colLoc.rowIdx].columns];
          const blocks = [...cols[colLoc.colIdx].blocks];

          // Insert at position if dropped on a block, otherwise append
          if (overBlock) {
            blocks.splice(overBlock.blockIdx, 0, newBlock);
          } else {
            blocks.push(newBlock);
          }

          cols[colLoc.colIdx] = { ...cols[colLoc.colIdx], blocks };
          rows[colLoc.rowIdx] = { ...rows[colLoc.rowIdx], columns: cols };
          return { ...prev, rows };
        });
        setSelectedBlockId(newBlock.id);
      }
      return;
    }

    // Reordering existing blocks within canvas
    if (activeData?.origin === 'canvas') {
      const activeLoc = findBlock(active.id as string);
      if (!activeLoc) return;

      // Find where the block was dropped
      let overLoc = findBlock(over.id as string);
      let targetColLoc = overLoc
        ? { rowIdx: overLoc.rowIdx, colIdx: overLoc.colIdx }
        : findColumn(over.id as string);

      if (!targetColLoc) return;

      updateTemplate((prev) => {
        const rows = JSON.parse(JSON.stringify(prev.rows));
        // Remove block from source
        const block = rows[activeLoc.rowIdx].columns[activeLoc.colIdx].blocks.splice(activeLoc.blockIdx, 1)[0];
        // Insert at target
        const targetBlocks = rows[targetColLoc!.rowIdx].columns[targetColLoc!.colIdx].blocks;
        const insertIdx = overLoc ? overLoc.blockIdx : targetBlocks.length;
        targetBlocks.splice(insertIdx, 0, block);
        return { ...prev, rows };
      });
    }
  };

  // Save
  const handleSave = async () => {
    if (!name.trim()) return;
    const html = renderToHtml(template);
    await onSave({ name: name.trim(), subject: subject.trim(), body: html, builderData: template });
  };

  const selectedBlock = selectedBlockId ? findBlock(selectedBlockId) : null;

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-background shrink-0">
        <img src={eqLogo} alt="EventQuo" className="h-7 opacity-80" />
        <div className="h-5 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" onClick={onClose} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
        <div className="h-5 w-px bg-border" />
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Template name *"
          className="max-w-[220px] h-8 text-sm font-medium"
        />
        <Input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject line (optional)"
          className="max-w-[260px] h-8 text-sm"
        />
        <div className="flex-1" />
        <Button
          type="button"
          size="sm"
          onClick={() => setShowAiDialog(true)}
          className="gap-1.5 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white border-0"
          title="Generate template with QuoAI (3 Quos)"
        >
          <Sparkles className="w-3.5 h-3.5" />
          QuoAI
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPreviewMode(!previewMode)}
          className="gap-1.5"
        >
          {previewMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {previewMode ? 'Edit' : 'Preview'}
        </Button>
        <Button type="button" size="sm" onClick={handleSave} disabled={saving || !name.trim()} className="gap-1.5">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save
        </Button>
      </div>

      {/* Global styles bar */}
      {!previewMode && (
        <GlobalStylesEditor
          styles={template.globalStyles}
          onChange={(updates) =>
            updateTemplate((prev) => ({
              ...prev,
              globalStyles: { ...prev.globalStyles, ...updates },
            }))
          }
        />
      )}

      {/* Main area */}
      {previewMode ? (
        <EmailPreview template={template} />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <div className="flex flex-1 min-h-0">
            {/* Left palette */}
            <BlockPalette onAddRow={handleAddRow} onImportHtml={(html) => {
              const newBlock = createBlock('html');
              newBlock.props.content = html;
              const row = createRow(1);
              row.columns[0].blocks.push(newBlock);
              updateTemplate((prev) => ({ ...prev, rows: [...prev.rows, row] }));
              setSelectedBlockId(newBlock.id);
            }} />

            {/* Canvas */}
            <div
              className="flex-1 overflow-y-auto"
              style={{ backgroundColor: template.globalStyles.backgroundColor }}
              onClick={() => { setSelectedBlockId(null); setSelectedRowId(null); }}
            >
              <div className="mx-auto py-8 px-4" style={{ maxWidth: template.globalStyles.contentWidth + 80 }}>
                <div
                  className="mx-auto shadow-md"
                  style={{
                    maxWidth: template.globalStyles.contentWidth,
                    backgroundColor: template.globalStyles.contentBackgroundColor,
                    borderRadius: template.globalStyles.borderRadius,
                    border: (template.globalStyles.contentBorderWidth ?? 0) > 0
                      ? `${template.globalStyles.contentBorderWidth}px solid ${template.globalStyles.contentBorderColor || '#e0e0e0'}`
                      : undefined,
                    overflow: 'hidden',
                  }}
                >
                  {template.rows.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                      <div className="w-16 h-16 rounded-full bg-muted/60 flex items-center justify-center mb-4">
                        <Plus className="w-8 h-8 text-muted-foreground" />
                      </div>
                      <p className="text-sm text-muted-foreground font-medium">Add a row from the left panel to start building</p>
                      <p className="text-xs text-muted-foreground mt-1">Then drag content blocks into the columns</p>
                    </div>
                  )}
                  <div className="space-y-3 p-2">
                    {template.rows.map((row, idx) => (
                      <CanvasRow
                        key={row.id}
                        row={row}
                        selectedBlockId={selectedBlockId}
                        isSelectedRow={selectedRowId === row.id}
                        onSelectBlock={handleSelectBlock}
                        onSelectRow={() => handleSelectRow(row.id)}
                        onDeleteBlock={(colId, blockId) => handleDeleteBlock(colId, blockId)}
                        onUpdateBlock={handleUpdateBlock}
                        onDeleteRow={() => handleDeleteRow(idx)}
                        onMoveRow={(dir) => handleMoveRow(idx, dir)}
                        isFirst={idx === 0}
                        isLast={idx === template.rows.length - 1}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right editor */}
            {selectedBlock && (
              <BlockEditor
                block={selectedBlock.block}
                onUpdate={(props) => handleUpdateBlock(selectedBlock.block.id, props)}
                onDelete={() => {
                  const col = template.rows[selectedBlock.rowIdx].columns[selectedBlock.colIdx];
                  handleDeleteBlock(col.id, selectedBlock.block.id);
                }}
              />
            )}
            {!selectedBlock && selectedRowId && (() => {
              const selectedRow = template.rows.find(r => r.id === selectedRowId);
              const selectedRowIdx = template.rows.findIndex(r => r.id === selectedRowId);
              if (!selectedRow) return null;
              return (
                <RowEditor
                  row={selectedRow}
                  onUpdate={(updates) => handleUpdateRow(selectedRowId, updates)}
                  onDelete={() => handleDeleteRow(selectedRowIdx)}
                />
              );
            })()}
          </div>

          <DragOverlay>
            {activeId?.startsWith('palette-') && (
              <div className="px-4 py-2.5 rounded-md border border-primary/40 bg-primary/10 text-sm font-medium text-primary shadow-lg backdrop-blur-sm">
                {activeId.replace('palette-', '').charAt(0).toUpperCase() + activeId.replace('palette-', '').slice(1)}
              </div>
            )}
          </DragOverlay>
        </DndContext>
      )}

      <AiTemplateGeneratorDialog
        open={showAiDialog}
        onOpenChange={setShowAiDialog}
        hasExistingContent={template.rows.length > 0}
        onGenerated={({ subject: aiSubject, template: aiTemplate }) => {
          setTemplate(aiTemplate);
          if (aiSubject && !subject.trim()) setSubject(aiSubject);
          setSelectedBlockId(null);
          setSelectedRowId(null);
        }}
      />
    </div>
  );
};

export default EmailBuilder;
