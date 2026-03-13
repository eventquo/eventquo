import { EmailTemplateData } from './types';
import { renderToHtml } from './renderToHtml';

interface EmailPreviewProps {
  template: EmailTemplateData;
}

const EmailPreview = ({ template }: EmailPreviewProps) => {
  const html = renderToHtml(template);
  return (
    <div className="flex-1 overflow-auto bg-muted/30 flex justify-center p-6">
      <div className="w-full" style={{ maxWidth: template.globalStyles.contentWidth + 80 }}>
        <iframe
          srcDoc={html}
          title="Email Preview"
          className="w-full bg-white rounded-md shadow-md border border-border"
          style={{ minHeight: 600, height: '100%' }}
          sandbox="allow-same-origin"
        />
      </div>
    </div>
  );
};

export default EmailPreview;
