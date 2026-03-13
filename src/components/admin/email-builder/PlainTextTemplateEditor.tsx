import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Save, Loader2 } from 'lucide-react';
import RichTextEditor from '../RichTextEditor';
import { EMAIL_TOKENS } from '../EmailTemplatesSettings';

interface PlainTextTemplateEditorProps {
  templateName: string;
  templateSubject: string;
  templateBody: string;
  onSave: (data: { name: string; subject: string; body: string; builderData: null }) => Promise<void>;
  onClose: () => void;
  saving: boolean;
}

const PlainTextTemplateEditor = ({
  templateName,
  templateSubject,
  templateBody,
  onSave,
  onClose,
  saving,
}: PlainTextTemplateEditorProps) => {
  const [name, setName] = useState(templateName);
  const [subject, setSubject] = useState(templateSubject);
  const [body, setBody] = useState(templateBody);

  const handleSave = async () => {
    if (!name.trim()) return;
    await onSave({ name: name.trim(), subject: subject.trim(), body, builderData: null });
  };

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border bg-background shrink-0">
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
