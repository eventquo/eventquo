import { useEditor, EditorContent, Extension } from "@tiptap/react";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import {
  Bold, Italic, Underline as UnderlineIcon, Strikethrough,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  List, ListOrdered, Heading1, Heading2, Heading3,
  Undo2, Redo2, Minus, Quote, ChevronDown, Link as LinkIcon,
  Palette, TextSelect, ImageIcon, Loader2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRef, useState } from "react";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEffect, useCallback } from "react";
import { toast } from "sonner";
import LinkTagDialog from "@/components/admin/email-builder/LinkTagDialog";
import BlogLinkDialog, { BlogLinkResult } from "@/components/admin/BlogLinkDialog";

interface TokenOption {
  token: string;
  label: string;
}

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
  tokens?: TokenOption[];
  onInsertToken?: (token: string) => void;
  compact?: boolean;
  showManualInput?: boolean;
  /** "email" (default) uses tag-tracking dialog, "blog" uses post/page picker */
  linkVariant?: "email" | "blog";
  /** "card" (default) wraps editor in bordered card. "page" renders flush, white, full-width with sticky toolbar. */
  variant?: "card" | "page";
}

const ToolbarButton = ({
  onClick,
  active,
  children,
  title,
}: {
  onClick: () => void;
  active?: boolean;
  children: React.ReactNode;
  title: string;
}) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className={`p-1.5 rounded transition-colors ${
      active
        ? "bg-primary/10 text-primary"
        : "text-muted-foreground hover:text-foreground hover:bg-muted"
    }`}
  >
    {children}
  </button>
);

const Divider = () => <div className="w-px h-5 bg-border mx-1" />;

/**
 * TipTap extension that decorates `{{token}}` and `[[manual_input]]` placeholders
 * inside the editor with high-contrast pills so admins can clearly see what they
 * have inserted (the raw text was nearly invisible against the page background).
 */
const PlaceholderHighlighter = Extension.create({
  name: "placeholderHighlighter",
  addProseMirrorPlugins() {
    const TOKEN_RE = /\{\{[\w.-]+\}\}/g;
    const MANUAL_RE = /\[\[[^\]]+\]\]/g;

    const buildDecorations = (doc: any) => {
      const decorations: Decoration[] = [];
      doc.descendants((node: any, pos: number) => {
        if (!node.isText || !node.text) return;
        const text: string = node.text;
        let m: RegExpExecArray | null;
        TOKEN_RE.lastIndex = 0;
        while ((m = TOKEN_RE.exec(text)) !== null) {
          const from = pos + m.index;
          const to = from + m[0].length;
          decorations.push(
            Decoration.inline(from, to, { class: "rte-token-pill" })
          );
        }
        MANUAL_RE.lastIndex = 0;
        while ((m = MANUAL_RE.exec(text)) !== null) {
          const from = pos + m.index;
          const to = from + m[0].length;
          decorations.push(
            Decoration.inline(from, to, { class: "rte-manual-pill" })
          );
        }
      });
      return DecorationSet.create(doc, decorations);
    };

    return [
      new Plugin({
        key: new PluginKey("placeholderHighlighter"),
        state: {
          init: (_: any, { doc }: any) => buildDecorations(doc),
          apply: (tr: any, old: DecorationSet) =>
            tr.docChanged ? buildDecorations(tr.doc) : old,
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});

const RichTextEditor = ({ content, onChange, placeholder, tokens, onInsertToken, compact, showManualInput, linkVariant = "email", variant = "card" }: RichTextEditorProps) => {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TextStyle,
      Color,
      Placeholder.configure({
        placeholder: placeholder || "Start typing your contract…",
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: { class: "text-primary underline cursor-pointer" },
      }).extend({
        addAttributes() {
          return {
            ...this.parent?.(),
            "data-tag-id": {
              default: null,
              parseHTML: (el: HTMLElement) => el.getAttribute("data-tag-id"),
              renderHTML: (attrs: Record<string, any>) => {
                if (!attrs["data-tag-id"]) return {};
                return { "data-tag-id": attrs["data-tag-id"] };
              },
            },
            target: {
              default: null,
              parseHTML: (el: HTMLElement) => el.getAttribute("target"),
              renderHTML: (attrs: Record<string, any>) =>
                attrs.target ? { target: attrs.target, rel: "noopener noreferrer" } : {},
            },
          };
        },
      }),
      Image.configure({
        inline: false,
        allowBase64: false,
        HTMLAttributes: { class: "max-w-full h-auto rounded-md my-2" },
      }),
      PlaceholderHighlighter,
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: compact
          ? "focus:outline-none min-h-[200px] px-4 py-3 font-sans text-sm leading-relaxed"
          : "focus:outline-none min-h-[500px] px-8 py-6 font-serif leading-relaxed",
      },
    },
  });

  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkInitialUrl, setLinkInitialUrl] = useState("");
  const [linkInitialTagId, setLinkInitialTagId] = useState<string | null>(null);
  const [linkInitialNewTab, setLinkInitialNewTab] = useState(false);
  const [linkHasSelection, setLinkHasSelection] = useState(false);

  const toggleLink = useCallback(() => {
    if (!editor) return;
    const attrs = editor.getAttributes("link");
    const sel = editor.state.selection;
    setLinkHasSelection(!sel.empty);
    setLinkInitialUrl(attrs.href || "");
    setLinkInitialTagId(attrs["data-tag-id"] || null);
    setLinkInitialNewTab(attrs.target === "_blank");
    setLinkDialogOpen(true);
  }, [editor]);

  const handleLinkSubmit = useCallback((url: string, tagId: string | null) => {
    if (!editor || !url) return;
    editor.chain().focus().extendMarkRange("link").setLink({
      href: url,
      ...(tagId ? { "data-tag-id": tagId } : {}),
    } as any).run();
  }, [editor]);

  const handleBlogLinkSubmit = useCallback((result: BlogLinkResult) => {
    if (!editor) return;
    const { href, newTab, insertText } = result;
    const sel = editor.state.selection;
    if (sel.empty && insertText) {
      editor.chain().focus()
        .insertContent({
          type: "text",
          text: insertText,
          marks: [{ type: "link", attrs: { href, target: newTab ? "_blank" : null } }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({
        href,
        target: newTab ? "_blank" : null,
      } as any).run();
    }
  }, [editor]);

  const handleLinkRemove = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().unsetLink().run();
  }, [editor]);


  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleImageUpload = useCallback(async (file: File) => {
    if (!editor) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "png";
      const path = `email-images/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("comm-attachments")
        .upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;
      const { data: urlData } = await supabase.storage
        .from("comm-attachments")
        .createSignedUrl(path, 60 * 60 * 24 * 365);
      if (urlData?.signedUrl) editor.chain().focus().setImage({ src: urlData.signedUrl }).run();
    } catch (err) {
      console.error("Image upload error:", err);
      toast.error("Failed to upload image");
    } finally {
      setUploading(false);
    }
  }, [editor]);

  const insertImageUrl = useCallback(() => {
    if (!editor) return;
    const url = window.prompt("Enter image URL:");
    if (url) {
      editor.chain().focus().setImage({ src: url }).run();
    }
  }, [editor]);

  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content, false);
    }
  }, [content]);

  if (!editor) return null;

  const isPage = variant === "page";
  return (
    <div className={isPage ? "bg-white flex flex-col h-full" : "border border-border rounded-lg bg-background flex flex-col overflow-hidden h-full"}>
      {/* Toolbar — sticky, does not scroll with content */}
      <div className={`flex items-center gap-0.5 px-3 py-2 border-b shrink-0 overflow-x-auto sticky top-0 z-20 ${isPage ? "bg-white border-slate-200" : "border-border bg-muted/50 backdrop-blur-sm"}`}>
        <ToolbarButton
          onClick={() => editor.chain().focus().undo().run()}
          title="Undo"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().redo().run()}
          title="Redo"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          active={editor.isActive("heading", { level: 1 })}
          title="Heading 1"
        >
          <Heading1 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          active={editor.isActive("heading", { level: 2 })}
          title="Heading 2"
        >
          <Heading2 className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          active={editor.isActive("heading", { level: 3 })}
          title="Heading 3"
        >
          <Heading3 className="w-3.5 h-3.5" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive("bold")}
          title="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive("italic")}
          title="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          active={editor.isActive("underline")}
          title="Underline"
        >
          <UnderlineIcon className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleStrike().run()}
          active={editor.isActive("strike")}
          title="Strikethrough"
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={toggleLink}
          active={editor.isActive("link")}
          title="Insert Link"
        >
          <LinkIcon className="w-3.5 h-3.5" />
        </ToolbarButton>

        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              title="Font Color"
              className="p-1.5 rounded transition-colors text-muted-foreground hover:text-foreground hover:bg-muted relative"
            >
              <Palette className="w-3.5 h-3.5" />
              <span
                className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded-full"
                style={{ backgroundColor: editor.getAttributes("textStyle").color || "currentColor" }}
              />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-3" align="start">
            <div className="grid grid-cols-6 gap-1.5">
              {[
                "#000000", "#374151", "#6b7280", "#9ca3af",
                "#dc2626", "#ea580c", "#d97706", "#ca8a04",
                "#16a34a", "#059669", "#0d9488", "#0891b2",
                "#2563eb", "#4f46e5", "#7c3aed", "#9333ea",
                "#c026d3", "#db2777", "#e11d48", "#f43f5e",
                "#f97316", "#facc15", "#a3e635", "#34d399",
              ].map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => editor.chain().focus().setColor(color).run()}
                  className="w-6 h-6 rounded-md border border-border hover:scale-110 transition-transform"
                  style={{ backgroundColor: color }}
                  title={color}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => editor.chain().focus().unsetColor().run()}
              className="mt-2 w-full text-xs text-muted-foreground hover:text-foreground transition-colors text-center py-1"
            >
              Reset to default
            </button>
          </PopoverContent>
        </Popover>

        <Divider />

        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          active={editor.isActive({ textAlign: "left" })}
          title="Align Left"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          active={editor.isActive({ textAlign: "center" })}
          title="Align Center"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          active={editor.isActive({ textAlign: "right" })}
          title="Align Right"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign("justify").run()}
          active={editor.isActive({ textAlign: "justify" })}
          title="Justify"
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive("bulletList")}
          title="Bullet List"
        >
          <List className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive("orderedList")}
          title="Numbered List"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </ToolbarButton>

        <Divider />

        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          active={editor.isActive("blockquote")}
          title="Quote"
        >
          <Quote className="w-3.5 h-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title="Horizontal Rule"
        >
          <Minus className="w-3.5 h-3.5" />
        </ToolbarButton>

        {/* Image insert */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              title="Insert Image"
              className={`p-1.5 rounded transition-colors ${
                uploading
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-2" align="start">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-muted transition-colors text-foreground"
            >
              Upload from device
            </button>
            <button
              type="button"
              onClick={insertImageUrl}
              className="w-full text-left px-2 py-1.5 text-xs rounded hover:bg-muted transition-colors text-foreground"
            >
              Paste image URL
            </button>
          </PopoverContent>
        </Popover>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleImageUpload(file);
            e.target.value = "";
          }}
        />

        <ToolbarButton
          onClick={() => editor.chain().focus().selectAll().deleteSelection().run()}
          title="Select All & Delete"
        >
          <TextSelect className="w-3.5 h-3.5" />
        </ToolbarButton>

        {tokens && tokens.length > 0 && (
          <>
            <div className="flex-1" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex items-center gap-1 px-3 py-1 text-[11px] font-medium rounded border border-border bg-muted/50 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors whitespace-nowrap"
                >
                  Insert Token <ChevronDown className="w-3 h-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="max-h-72 overflow-y-auto w-72 p-1 bg-popover border border-border shadow-md rounded-md"
                onCloseAutoFocus={(e) => e.preventDefault()}
              >
                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b border-border mb-1">
                  Auto-Populate Tokens
                </div>
                {tokens.filter(t => !t.token.match(/\{\{(payment_terms|deposit_percent|deposit_amount|balance_amount|balance_due_days|invoice_total|invoice_table)\}\}/)).map((t) => (
                  <DropdownMenuItem
                    key={t.token}
                    onMouseDown={(e) => e.preventDefault()}
                    onSelect={() => {
                      navigator.clipboard.writeText(t.token);
                      toast.success(`${t.token} copied to clipboard`);
                    }}
                    className="flex items-center justify-between px-2 py-1.5 text-sm rounded-sm cursor-pointer hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                  >
                    <code className="text-xs font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded">{t.token}</code>
                    <span className="text-xs text-muted-foreground ml-2">{t.label}</span>
                  </DropdownMenuItem>
                ))}
                {tokens.some(t => t.token.match(/\{\{(payment_terms|deposit_percent|deposit_amount|balance_amount|balance_due_days|invoice_total|invoice_table)\}\}/)) && (
                  <>
                    <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b border-border mt-1 mb-1">
                      Booking Wizard Tokens
                    </div>
                    {tokens.filter(t => t.token.match(/\{\{(payment_terms|deposit_percent|deposit_amount|balance_amount|balance_due_days|invoice_total|invoice_table)\}\}/)).map((t) => (
                      <DropdownMenuItem
                        key={t.token}
                        onMouseDown={(e) => e.preventDefault()}
                        onSelect={() => {
                          navigator.clipboard.writeText(t.token);
                          toast.success(`${t.token} copied to clipboard`);
                        }}
                        className="flex items-center justify-between px-2 py-1.5 text-sm rounded-sm cursor-pointer hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
                      >
                        <code className="text-xs font-mono text-primary bg-primary/10 px-1.5 py-0.5 rounded">{t.token}</code>
                        <span className="text-xs text-muted-foreground ml-2">{t.label}</span>
                      </DropdownMenuItem>
                    ))}
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Manual Input Placeholder insertion – only for agreement templates */}
            {showManualInput && (
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-yellow-400/60 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-400 hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-colors"
                >
                  Manual Input <ChevronDown className="w-3 h-3" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-3" align="end">
                <p className="text-xs text-muted-foreground mb-2">Type a name for the manual input field the planner fills during booking:</p>
                <form onSubmit={(e) => {
                  e.preventDefault();
                  const input = (e.target as HTMLFormElement).elements.namedItem("manualName") as HTMLInputElement;
                  const val = input.value.trim();
                  if (!val) return;
                  const tag = `[[${val}]]`;
                  editor.chain().focus().insertContent(tag).run();
                  input.value = "";
                  toast.success(`Inserted ${tag}`);
                }} className="flex gap-1.5">
                  <input
                    name="manualName"
                    placeholder="e.g. Custom Scope"
                    className="flex-1 px-2 py-1.5 text-xs border border-border rounded bg-background text-foreground placeholder:text-muted-foreground"
                  />
                  <button type="submit" className="px-2.5 py-1.5 text-xs font-medium rounded bg-yellow-500 text-white hover:bg-yellow-600 transition-colors">
                    Insert
                  </button>
                </form>
              </PopoverContent>
            </Popover>
            )}
          </>
        )}
      </div>

      {/* Editor area */}
      <div className={`overflow-y-auto flex-1 ${isPage ? "bg-white" : compact ? "" : "bg-muted/20 p-4 md:p-8"}`} style={{ overscrollBehavior: "contain" }} onWheel={(e) => e.stopPropagation()}>
        <div className={isPage ? "max-w-4xl mx-auto px-6 md:px-12 py-8 min-h-full" : compact ? "" : "bg-background shadow-md mx-auto max-w-[800px] min-h-[600px] rounded-lg border border-border/50"}>
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Tiptap prose color overrides */}
      <style>{`
        .tiptap.ProseMirror {
          color: hsl(var(--foreground));
        }
        .tiptap.ProseMirror p.is-editor-empty:first-child::before {
          color: hsl(var(--muted-foreground));
          content: attr(data-placeholder);
          float: left;
          height: 0;
          pointer-events: none;
        }
        .tiptap.ProseMirror p {
          margin-bottom: 0.75em;
          line-height: 1.7;
        }
        .tiptap.ProseMirror h1 {
          font-size: 1.875em;
          font-weight: 700;
          color: hsl(var(--foreground));
          margin-top: 1.25em;
          margin-bottom: 0.6em;
          line-height: 1.2;
        }
        .tiptap.ProseMirror h2 {
          font-size: 1.5em;
          font-weight: 600;
          color: hsl(var(--foreground));
          margin-top: 1.15em;
          margin-bottom: 0.5em;
          line-height: 1.3;
        }
        .tiptap.ProseMirror h3 {
          font-size: 1.25em;
          font-weight: 600;
          color: hsl(var(--foreground));
          margin-top: 1em;
          margin-bottom: 0.4em;
          line-height: 1.4;
        }
        .tiptap.ProseMirror blockquote {
          border-left: 3px solid hsl(var(--border));
          padding-left: 1rem;
          margin: 1em 0;
          color: hsl(var(--muted-foreground));
          font-style: italic;
        }
        .tiptap.ProseMirror ul {
          list-style-type: disc;
          padding-left: 1.5rem;
          margin: 0.75em 0;
        }
        .tiptap.ProseMirror ol {
          list-style-type: decimal;
          padding-left: 1.5rem;
          margin: 0.75em 0;
        }
        .tiptap.ProseMirror ul li,
        .tiptap.ProseMirror ol li {
          margin-bottom: 0.35em;
          line-height: 1.6;
        }
        .tiptap.ProseMirror ul li p,
        .tiptap.ProseMirror ol li p {
          margin-bottom: 0.25em;
        }
        .tiptap.ProseMirror hr {
          border: none;
          border-top: 1px solid hsl(var(--border));
          margin: 1.5em 0;
        }
        .tiptap.ProseMirror img {
          max-width: 100%;
          height: auto;
          border-radius: 0.375rem;
          margin: 0.75rem 0;
          cursor: default;
        }
        .tiptap.ProseMirror img.ProseMirror-selectednode {
          outline: 2px solid hsl(var(--primary));
          outline-offset: 2px;
        }
      `}</style>
      {/* Highlight {{tokens}} and [[manual_input]] tags so they're clearly visible in the editor */}
      <style>{`
        .tiptap.ProseMirror .rte-token-pill {
          display: inline;
          background-color: #eef2ff;
          color: #4338ca;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.85em;
          font-weight: 600;
          padding: 2px 6px;
          border-radius: 4px;
          border: 1px solid #c7d2fe;
          white-space: nowrap;
        }
        .tiptap.ProseMirror .rte-manual-pill {
          display: inline;
          background-color: #fef3c7;
          color: #92400e;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 0.85em;
          font-weight: 600;
          font-style: italic;
          padding: 2px 6px;
          border-radius: 4px;
          border: 1px dashed #f59e0b;
          white-space: nowrap;
        }
      `}</style>
      {linkVariant === "blog" ? (
        <BlogLinkDialog
          open={linkDialogOpen}
          onOpenChange={setLinkDialogOpen}
          initialUrl={linkInitialUrl}
          initialNewTab={linkInitialNewTab}
          hasSelection={linkHasSelection}
          onSubmit={handleBlogLinkSubmit}
          onRemove={handleLinkRemove}
        />
      ) : (
        <LinkTagDialog
          open={linkDialogOpen}
          onOpenChange={setLinkDialogOpen}
          initialUrl={linkInitialUrl}
          initialTagId={linkInitialTagId}
          onSubmit={handleLinkSubmit}
        />
      )}
    </div>
  );
};

export default RichTextEditor;
