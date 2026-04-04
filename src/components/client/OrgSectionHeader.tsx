import type { OrgInfo } from "@/hooks/useClientPortal";

interface OrgSectionHeaderProps {
  org: OrgInfo;
  /** Hide when there's only one org */
  hide?: boolean;
}

const OrgSectionHeader = ({ org, hide }: OrgSectionHeaderProps) => {
  if (hide) return null;

  const logoSrc = org.monogram_url || org.logo_url;

  return (
    <div className="flex items-center gap-2.5 mb-3 mt-6 first:mt-0">
      {logoSrc ? (
        <img
          src={logoSrc}
          alt={org.name}
          className="w-6 h-6 rounded-md object-contain bg-muted border border-border"
        />
      ) : (
        <span className="w-6 h-6 rounded-md bg-primary/10 border border-border flex items-center justify-center text-[11px] font-bold text-primary">
          {org.name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">
        {org.name}
      </span>
    </div>
  );
};

export default OrgSectionHeader;
