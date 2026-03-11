import { BarChart3 } from "lucide-react";

interface Props {
  section: string;
}

const SectionAnalyticsPlaceholder = ({ section }: Props) => (
  <div className="flex flex-col items-center justify-center py-24 text-muted-foreground gap-3">
    <BarChart3 className="w-10 h-10 opacity-30" />
    <p className="text-sm font-medium">{section} Analytics</p>
    <p className="text-xs opacity-60">Charts and insights coming soon</p>
  </div>
);

export default SectionAnalyticsPlaceholder;
