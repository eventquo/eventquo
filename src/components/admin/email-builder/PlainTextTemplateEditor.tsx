import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Save, Loader2, Plus } from 'lucide-react';
import RichTextEditor from '../RichTextEditor';
import { EMAIL_TOKENS, type TemplateCategory } from '../EmailTemplatesSettings';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

interface PlainTextTemplateEditorProps {
  templateName: string;
  templateSubject: string;
  templateBody: string;
  templateCategoryId: string | null;
  templateChannel?: string;
  categories: TemplateCategory[];
  orgId: string;
  onCategoryCreated: () => void;
  onSave: (data: { name: string; subject: string; body: string; builderData: null; categoryId?: string | null; channel?: string }) => Promise<void>;
  onClose: () => void;
  saving: boolean;
}

const PlainTextTemplateEditor = ({
  templateName,
  templateSubject,
  templateBody,
  templateCategoryId,
  templateChannel,
  categories,
  orgId,
  onCategoryCreated,
  onSave,
  onClose,
  saving,
}: PlainTextTemplateEditorProps) => {
  const [name, setName] = useState(templateName);
  const [subject, setSubject] = useState(templateSubject);
  const [body, setBody] = useState(templateBody);
  const [categoryId, setCategoryId] = useState<string | null>(templateCategoryId);
  const [channel, setChannel] = useState(templateChannel || "email");
  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    await onSave({ name: name.trim(), subject: subject.trim(), body, builderData: null, categoryId, channel });
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim() || !orgId) return;
    setCreatingCategory(true);
    const { data, error } = await (supabase.from("template_categories" as any).insert({
      name: newCategoryName.trim(),
      color: "#3b82f6",
      sort_order: categories.length,
      org_id: orgId,
    } as any).select("id").single() as any);
    setCreatingCategory(false);
    if (error) {
      toast.error("Failed to create category");
      return;
    }
    toast.success("Category created");
    setCategoryId(data.id);
    setNewCategoryName("");
    setShowNewCategory(false);
    onCategoryCreated();
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-background shrink-0 flex-wrap">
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
        <div className="h-5 w-px bg-border" />
        <Select value={channel} onValueChange={setChannel}>
          <SelectTrigger className="w-[120px] h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="email">Email</SelectItem>
            <SelectItem value="sms">Message</SelectItem>
            <SelectItem value="social">Social DM</SelectItem>
          </SelectContent>
        </Select>
        <div className="h-5 w-px bg-border" />
        {showNewCategory ? (
          <div className="flex items-center gap-1.5">
            <Input
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="Category name"
              className="w-[140px] h-8 text-sm"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateCategory();
                if (e.key === "Escape") setShowNewCategory(false);
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCreateCategory}
              disabled={creatingCategory || !newCategoryName.trim()}
              className="h-8 px-2"
            >
              {creatingCategory ? <Loader2 className="w-3 h-3 animate-spin" /> : "Add"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowNewCategory(false)}
              className="h-8 px-2 text-xs"
            >
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <Select
              value={categoryId || "none"}
              onValueChange={(v) => setCategoryId(v === "none" ? null : v)}
            >
              <SelectTrigger className="w-[160px] h-8 text-xs">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No category</SelectItem>
                {categories.map(cat => (
                  <SelectItem key={cat.id} value={cat.id}>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                      {cat.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowNewCategory(true)}
              className="h-8 px-2 text-xs gap-1"
            >
              <Plus className="w-3 h-3" /> New
            </Button>
          </div>
        )}
        <div className="flex-1" />
        <Button type="button" size="sm" onClick={handleSave} disabled={saving || !name.trim()} className="gap-1.5">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save
        </Button>
      </div>

      {/* Editor */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <RichTextEditor
          content={body}
          onChange={setBody}
          placeholder="Write your email content…"
          tokens={EMAIL_TOKENS}
          compact
        />
      </div>
    </div>
  );
};

export default PlainTextTemplateEditor;
