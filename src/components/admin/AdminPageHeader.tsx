import { ComponentType, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, type LucideProps } from "lucide-react";

interface AdminPageHeaderProps {
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  backTo?: string;
  backLabel?: string;
  tabs?: ReactNode;
  /** Optional Lucide icon rendered as a gradient glass tile to the right of the title. */
  icon?: ComponentType<LucideProps>;
}

const AdminPageHeader = ({ title, subtitle, children, backTo, backLabel, tabs, icon: Icon }: AdminPageHeaderProps) => {

  return (
    <div
      className="bg-background border-b mb-4 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 flex items-center sticky top-0 z-20 min-h-[65px]"
    >
      {backTo && (
        <Link
          to={backTo}
          className="text-sm font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mr-3 transition-colors shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
          {backLabel || "Back"}
        </Link>
      )}
      {(title || subtitle || Icon) && (
        <div className="min-w-0 shrink-0 flex items-center gap-2.5">
          {title && (
            <h1 className="text-lg font-semibold text-foreground truncate leading-tight tracking-tight">
              {title}
            </h1>
          )}
          {Icon && (
            <span
              aria-hidden
              className="relative shrink-0 w-9 h-9 rounded-xl flex items-center justify-center
                         bg-gradient-to-br from-primary/15 via-primary/5 to-transparent
                         border border-primary/20
                         shadow-[inset_0_1px_0_0_hsl(var(--background)/0.7),0_1px_2px_0_hsl(var(--foreground)/0.04)]"
            >
              <Icon className="w-[18px] h-[18px] text-primary" strokeWidth={2} />
            </span>
          )}
          {subtitle && <span className="text-xs text-muted-foreground truncate leading-tight">{subtitle}</span>}
        </div>
      )}
      {tabs && (
        <div className="flex items-center ml-2 shrink-0">
          {tabs}
        </div>
      )}
      <div className="flex-1 min-w-2" />
      {children && <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto overflow-visible max-w-[60vw] sm:max-w-none scrollbar-hide">{children}</div>}
    </div>
  );
};

export default AdminPageHeader;
