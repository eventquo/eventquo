import { useRef, useEffect, useState, useCallback } from 'react';
import { Bold, Italic, Link, Unlink, Paintbrush, Braces, List, ListOrdered, Underline, Strikethrough } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { EMAIL_TOKENS } from '@/components/admin/EmailTemplatesSettings';

interface InlineTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  style?: React.CSSProperties;
  placeholder?: string;
}

const PRESET_COLORS = [
  '#333333', '#000000', '#ffffff', '#1a1a2e', '#e94560',
  '#0f3460', '#16213e', '#533483', '#2b2d42', '#ef233c',
  '#d90429', '#8d99ae', '#2ec4b6', '#e71d36', '#ff9f1c',
  '#606c38', '#283618', '#dda15e', '#bc6c25', '#264653',
];

const InlineTextEditor = ({ content, onChange, style, placeholder }: InlineTextEditorProps) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [showToolbar, setShowToolbar] = useState(false);
  const [toolbarPos, setToolbarPos] = useState({ top: 0, left: 0 });
  const [linkUrl, setLinkUrl] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const savedSelection = useRef<Range | null>(null);

  // Set initial content
  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== content) {
      editorRef.current.innerHTML = content || '';
    }
  }, []);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelection.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    if (savedSelection.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(savedSelection.current);
    }
  };

  const updateToolbarPosition = useCallback(() => {
    if (!editorRef.current) return;
    const sel = window.getSelection();
    
    // Show toolbar when editor is focused (even without selection)
    if (!sel || !editorRef.current.contains(sel.anchorNode)) {
      setShowToolbar(false);
      return;
    }

    if (sel.isCollapsed) {
      // Cursor only (no selection) — position toolbar above cursor
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const editorRect = editorRef.current.getBoundingClientRect();
      setToolbarPos({
        top: rect.top - editorRect.top - 44,
        left: Math.max(0, rect.left - editorRect.left - 120),
      });
    } else {
      // Text selected
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const editorRect = editorRef.current.getBoundingClientRect();
      setToolbarPos({
        top: rect.top - editorRect.top - 44,
        left: Math.max(0, rect.left - editorRect.left + rect.width / 2 - 120),
      });
    }
    setShowToolbar(true);
    saveSelection();
  }, []);

  const handleInput = () => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const handleMouseUp = () => {
    setTimeout(updateToolbarPosition, 10);
  };

  const handleKeyUp = (e: React.KeyboardEvent) => {
    setTimeout(updateToolbarPosition, 10);
  };

  const execCommand = (command: string, value?: string) => {
    restoreSelection();
    document.execCommand(command, false, value);
    editorRef.current?.focus();
    handleInput();
    setTimeout(updateToolbarPosition, 10);
  };

  const handleBold = () => execCommand('bold');
  const handleItalic = () => execCommand('italic');
  const handleUnderline = () => execCommand('underline');
  const handleStrikethrough = () => execCommand('strikeThrough');
  const handleBulletList = () => execCommand('insertUnorderedList');
  const handleOrderedList = () => execCommand('insertOrderedList');

  const handleLink = () => {
    saveSelection();
    setShowLinkInput(true);
  };

  const applyLink = () => {
    if (linkUrl.trim()) {
      restoreSelection();
      document.execCommand('createLink', false, linkUrl.trim());
      if (editorRef.current) {
        editorRef.current.querySelectorAll('a').forEach((a) => {
          a.style.color = '#2563eb';
          a.style.textDecoration = 'underline';
          a.setAttribute('target', '_blank');
        });
      }
      handleInput();
    }
    setShowLinkInput(false);
    setLinkUrl('');
  };

  const handleUnlink = () => execCommand('unlink');

  const handleColor = (color: string) => {
    execCommand('foreColor', color);
  };

  const insertToken = (token: string) => {
    restoreSelection();
    document.execCommand('insertText', false, token);
    editorRef.current?.focus();
    handleInput();
    setTimeout(updateToolbarPosition, 10);
  };

  const handleBlur = (e: React.FocusEvent) => {
    const related = e.relatedTarget as HTMLElement | null;
    if (related?.closest('[data-inline-toolbar]')) return;
    if (related?.closest('[data-radix-popper-content-wrapper]')) return;
    if (related?.closest('[role="dialog"]')) return;
    setTimeout(() => {
      const active = document.activeElement as HTMLElement | null;
      if (active?.closest('[data-inline-toolbar]')) return;
      if (active?.closest('[data-radix-popper-content-wrapper]')) return;
      if (document.querySelector('[data-radix-popper-content-wrapper]:hover')) return;
      setShowToolbar(false);
      setShowLinkInput(false);
    }, 300);
  };

  const handleFocus = () => {
    setTimeout(updateToolbarPosition, 10);
  };

  const isActive = (command: string) => {
    try {
      return document.queryCommandState(command);
    } catch {
      return false;
    }
  };

  return (
    <div className="relative">
      {/* Floating toolbar */}
      {showToolbar && (
        <div
          data-inline-toolbar
          className="absolute z-50 flex items-center gap-0.5 rounded-lg border border-border bg-popover shadow-lg px-1.5 py-1"
          style={{ top: toolbarPos.top, left: toolbarPos.left }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {showLinkInput ? (
            <div className="flex items-center gap-1">
              <Input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://…"
                className="h-6 w-40 text-xs"
                autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') applyLink(); if (e.key === 'Escape') { setShowLinkInput(false); setLinkUrl(''); } }}
              />
              <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={applyLink}>
                OK
              </Button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleBold(); }}
                className={`p-1.5 rounded transition-colors ${isActive('bold') ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleItalic(); }}
                className={`p-1.5 rounded transition-colors ${isActive('italic') ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleUnderline(); }}
                className={`p-1.5 rounded transition-colors ${isActive('underline') ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                title="Underline"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleStrikethrough(); }}
                className={`p-1.5 rounded transition-colors ${isActive('strikeThrough') ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                title="Strikethrough"
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-border mx-0.5" />
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleBulletList(); }}
                className={`p-1.5 rounded transition-colors ${isActive('insertUnorderedList') ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                title="Bullet List"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleOrderedList(); }}
                className={`p-1.5 rounded transition-colors ${isActive('insertOrderedList') ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'}`}
                title="Numbered List"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-border mx-0.5" />
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleLink(); }}
                className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title="Add Link"
              >
                <Link className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); handleUnlink(); }}
                className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title="Remove Link"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
              <div className="w-px h-4 bg-border mx-0.5" />
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Text Color"
                  >
                    <Paintbrush className="w-3.5 h-3.5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-2" side="top" align="center" onMouseDown={(e) => e.preventDefault()}>
                  <div className="grid grid-cols-5 gap-1">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); handleColor(c); }}
                        className="w-6 h-6 rounded border border-border hover:scale-110 transition-transform"
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
              <div className="w-px h-4 bg-border mx-0.5" />
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    title="Insert Token"
                  >
                    <Braces className="w-3.5 h-3.5" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-48 p-1" side="top" align="center" onMouseDown={(e) => e.preventDefault()}>
                  <div className="space-y-0.5">
                    {EMAIL_TOKENS.map((t) => (
                      <button
                        key={t.token}
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); insertToken(t.token); }}
                        className="w-full text-left px-2.5 py-1.5 rounded text-xs hover:bg-muted transition-colors flex items-center justify-between"
                      >
                        <span className="text-foreground">{t.label}</span>
                        <span className="text-[10px] text-muted-foreground font-mono">{t.token}</span>
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>
            </>
          )}
        </div>
      )}

      {/* Editable area */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={handleInput}
        onMouseUp={handleMouseUp}
        onKeyUp={handleKeyUp}
        onBlur={handleBlur}
        onFocus={handleFocus}
        style={{
          ...style,
          outline: 'none',
          cursor: 'text',
          minHeight: '1.5em',
        }}
        data-placeholder={placeholder || 'Type your content…'}
        className="empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground empty:before:italic inline-text-editor-content"
      />
    </div>
  );
};

export default InlineTextEditor;
