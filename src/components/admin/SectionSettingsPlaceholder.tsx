import { Settings2 } from "lucide-react";

interface Props {
  section: string;
  children?: React.ReactNode;
}

const SectionSettingsPlaceholder = ({ section, children }: Props) => (
  <div className="max-w-2xl mx-auto py-8 space-y-6">
    <div className="flex items-center gap-2 text-foreground">
      <Settings2 className="w-5 h-5" />
      <h2 className="text-lg font-semibold">{section} Settings</h2>
    </div>
    {children || (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
        <p className="text-sm opacity-60">Settings & customization options coming soon</p>
      </div>
    )}
  </div>
);

export default SectionSettingsPlaceholder;
