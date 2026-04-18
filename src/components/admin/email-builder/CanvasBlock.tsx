import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2 } from 'lucide-react';
import { Block, BlockProps } from './types';
import InlineTextEditor from './InlineTextEditor';

interface CanvasBlockProps {
  block: Block;
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onUpdate?: (props: Partial<BlockProps>) => void;
}

const CanvasBlock = ({ block, isSelected, onSelect, onDelete, onUpdate }: CanvasBlockProps) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    data: { origin: 'canvas', blockId: block.id },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const p = block.props;

  const renderPreview = () => {
    switch (block.type) {
      case 'heading':
      case 'text':
        return (
          <InlineTextEditor
            content={p.content || ''}
            onChange={(html) => onUpdate?.({ content: html })}
            style={{
              fontSize: `${Math.min(p.fontSize || 15, 32)}px`,
              fontWeight: p.fontWeight || '400',
              color: p.color || '#333',
              textAlign: (p.textAlign || 'left') as any,
              lineHeight: p.lineHeight || 1.5,
              fontFamily: p.fontFamily || 'inherit',
            }}
            placeholder={block.type === 'heading' ? 'Type heading…' : 'Type your content…'}
          />
        );
      case 'image':
      case 'logo': {
        if (!p.src) {
          return (
            <div className="flex items-center justify-center h-20 bg-muted/40 rounded border border-dashed border-border text-xs text-muted-foreground">
              {block.type === 'logo' ? 'Drop your logo here' : 'Click to set image'}
            </div>
          );
        }
        const align = p.align || 'center';
        const marginMap = { left: '0 auto 0 0', center: '0 auto', right: '0 0 0 auto' };
        return (
          <img
            src={p.src}
            alt={p.alt || ''}
            style={{
              display: 'block',
              maxWidth: '100%',
              width: `${p.width || 100}%`,
              borderRadius: `${p.borderRadius || 0}px`,
              margin: marginMap[align],
            }}
          />
        );
      }
      case 'button':
        return (
          <div style={{ textAlign: p.textAlign || 'center', padding: '4px 0' }}>
            <span
              style={{
                display: 'inline-block',
                width: p.fullWidth ? '100%' : 'auto',
                backgroundColor: p.backgroundColor || '#131919',
                color: p.textColor || '#fff',
                fontSize: `${p.fontSize || 15}px`,
                fontWeight: p.fontWeight || '600',
                padding: `${p.paddingY || 14}px ${p.paddingX || 32}px`,
                borderRadius: `${p.btnBorderRadius || 6}px`,
                textAlign: 'center',
                cursor: 'default',
              }}
            >
              {p.label || 'Button'}
            </span>
          </div>
        );
      case 'divider':
        return (
          <hr
            style={{
              border: 'none',
              borderTop: `${p.borderWidth || 1}px ${p.borderStyle || 'solid'} ${p.borderColor || '#e0e0e0'}`,
              margin: '4px 0',
            }}
          />
        );
      case 'spacer':
        return (
          <div
            className="flex items-center justify-center text-[10px] text-muted-foreground"
            style={{ height: `${Math.min(p.height || 24, 80)}px` }}
          >
            {p.height || 24}px
          </div>
        );
      case 'social':
        return (
          <div style={{ textAlign: p.textAlign || 'center', padding: '4px 0' }} className="flex items-center justify-center gap-2">
            {(p.links || []).map((l, i) => (
              <span key={i} className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-muted text-xs font-medium text-muted-foreground capitalize">
                {l.platform[0]}
              </span>
            ))}
          </div>
        );
      case 'signature': {
        const ff = p.fontFamily || "'Raleway', Arial, sans-serif";
        const clr = p.color || '#333';
        const hasPhoto = !!p.sigPhoto;
        return (
          <div style={{ fontFamily: ff, padding: '12px 0', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
            {/* Avatar circle */}
            <div style={{
              width: 56, height: 56, minWidth: 56, borderRadius: '50%',
              overflow: 'hidden', backgroundColor: '#e2dad4',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: '2px solid #e2dad4',
            }}>
              {hasPhoto ? (
                <img src={p.sigPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: 20, fontWeight: 700, color: '#131919', lineHeight: 1 }}>
                  {(p.sigName || 'Y')[0].toUpperCase()}
                </span>
              )}
            </div>
            {/* Info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: clr, lineHeight: 1.3 }}>{p.sigName || 'Your Name'}</div>
              <div style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.4, marginTop: 1 }}>{p.sigTitle || 'Your Title'}</div>
              {p.sigCompany && <div style={{ fontSize: 12, fontWeight: 500, color: clr, marginTop: 4, letterSpacing: 0.3, textTransform: 'uppercase' as const }}>{p.sigCompany}</div>}
              <div style={{ width: 28, height: 2, backgroundColor: '#e2dad4', margin: '8px 0' }} />
              <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.8 }}>
                {p.sigPhone && <div>{p.sigPhone}{p.sigExtension ? ` ext. ${p.sigExtension}` : ''}</div>}
                {p.sigMobile && <div>{p.sigMobile} <span style={{ fontSize: 11 }}>(mobile)</span></div>}
                {p.sigEmail && <div style={{ color: '#2563eb' }}>{p.sigEmail}</div>}
                {p.sigWebsite && <div style={{ color: '#2563eb' }}>{p.sigWebsite}</div>}
              </div>
            </div>
          </div>
        );
      }
      case 'html':
        return (
          <div className="relative">
            {p.content ? (
              <div
                className="pointer-events-none"
                dangerouslySetInnerHTML={{ __html: p.content }}
                style={{
                  maxWidth: '100%',
                  overflow: 'hidden',
                  borderRadius: (p.htmlBorderRadius || 0) > 0 ? `${p.htmlBorderRadius}px` : undefined,
                }}
              />
            ) : (
              <div className="flex items-center justify-center h-20 bg-muted/40 rounded border border-dashed border-border text-xs text-muted-foreground">
                Click to add HTML content
              </div>
            )}
          </div>
        );
      default:
        return <div className="p-2 text-xs text-muted-foreground">Unknown block</div>;
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      className={`group relative rounded-sm transition-all ${
        isSelected
          ? 'ring-2 ring-primary/60 shadow-sm'
          : 'ring-1 ring-transparent hover:ring-border'
      }`}
    >
      {/* Drag handle + delete */}
      <div className="absolute -left-0.5 top-1/2 -translate-y-1/2 -translate-x-full opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-0.5">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-0.5 text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="absolute -right-0.5 top-0 translate-x-full opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          className="p-1 text-muted-foreground hover:text-destructive transition-colors"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      <div className="p-1.5">{renderPreview()}</div>
    </div>
  );
};

export default CanvasBlock;
