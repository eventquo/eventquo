import { BadgeCheck } from "lucide-react";
import { PartnerMembership } from "@/hooks/usePartnerMembership";

const durationLabel = (m: PartnerMembership) => {
  if (m.discount_unit === "lifetime") return "for life while your membership stays active";
  const n = m.discount_count || 0;
  if (!n) return "on your subscription";
  return `for your first ${n} ${m.discount_unit === "years" ? (n === 1 ? "year" : "years") : n === 1 ? "month" : "months"}`;
};

const PartnerMemberBanner = ({ membership }: { membership: PartnerMembership }) => (
  <div
    className="rounded-sm border p-4 mb-6 flex items-start gap-3"
    style={{ borderColor: `${membership.badge_color}55`, backgroundColor: `${membership.badge_color}14` }}
  >
    {membership.logo_url ? (
      <img src={membership.logo_url} alt={membership.name} className="h-10 w-10 rounded-full object-contain bg-background shrink-0" />
    ) : (
      <BadgeCheck className="w-5 h-5 mt-0.5 shrink-0" style={{ color: membership.badge_color }} />
    )}
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider text-white"
          style={{ backgroundColor: membership.badge_color }}
        >
          <BadgeCheck className="w-3 h-3" /> {membership.badge_label}
        </span>
        <span className="text-sm font-medium text-foreground">Verified member of {membership.name}</span>
      </div>
      <p className="text-sm text-muted-foreground mt-1">
        Your {membership.discount_percent}% member discount is applied automatically at checkout{" "}
        {durationLabel(membership)}.
      </p>
    </div>
  </div>
);

export default PartnerMemberBanner;
