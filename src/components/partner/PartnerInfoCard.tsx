import { Sparkles } from "lucide-react";

export interface PartnerInfo {
  id: string;
  name: string;
  badge_label: string;
  badge_color: string;
  info_title: string | null;
  info_description: string | null;
  info_logo_url: string | null;
  logo_url: string | null;
}

interface Props {
  partners: PartnerInfo[];
}

const PartnerInfoCard = ({ partners }: Props) => {
  if (!partners.length) return null;

  return (
    <div className="space-y-4 lg:sticky lg:top-4">
      {partners.map((p) => {
        const logo = p.info_logo_url || p.logo_url;
        return (
          <div
            key={p.id}
            className="rounded-2xl border bg-card p-5 shadow-sm"
            style={{ borderColor: `${p.badge_color}40` }}
          >
            <div className="flex items-center gap-2 mb-3">
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white"
                style={{ backgroundColor: p.badge_color }}
              >
                <Sparkles className="w-3 h-3" /> {p.badge_label}
              </span>
            </div>
            <h3 className="text-base font-semibold text-foreground mb-3">
              {p.info_title || `What is ${p.badge_label}?`}
            </h3>
            <div className="flex items-start gap-4">
              {logo && (
                <img
                  src={logo}
                  alt={p.name}
                  className="w-20 h-20 rounded-full object-contain bg-muted shrink-0"
                />
              )}
              <p className="text-sm text-muted-foreground leading-relaxed">
                {p.info_description || `Templates provided and verified by ${p.name}.`}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PartnerInfoCard;
