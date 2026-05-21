import { Sparkles } from "lucide-react";

interface Props {
  label: string;
  color: string;
  className?: string;
}

const PartnerBadge = ({ label, color, className = "" }: Props) => (
  <span
    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white ${className}`}
    style={{ backgroundColor: color }}
  >
    <Sparkles className="w-2.5 h-2.5" /> {label}
  </span>
);

export default PartnerBadge;
