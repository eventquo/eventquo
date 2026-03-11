import { Clock } from "lucide-react";

interface Props {
  section: string;
}

const SectionActivityPlaceholder = ({ section }: Props) => (
  <div className="flex flex-col items-center justify-center py-24 text-muted-foreground gap-3">
    <Clock className="w-10 h-10 opacity-30" />
    <p className="text-sm font-medium">{section} Activity Log</p>
    <p className="text-xs opacity-60">User activity tracking coming soon</p>
  </div>
);

export default SectionActivityPlaceholder;
