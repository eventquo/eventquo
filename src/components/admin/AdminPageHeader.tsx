import { ComponentType, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, type LucideProps } from "lucide-react";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";

interface AdminPageHeaderProps {
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  backTo?: string;
  backLabel?: string;
  tabs?: ReactNode;
  /** Optional Lucide icon rendered to the left of the title. */
  icon?: ComponentType<LucideProps>;
  className?: string;
}

const AdminPageHeader = ({ title, subtitle, children, backTo, backLabel, tabs, icon: Icon, className }: AdminPageHeaderProps) => {

  return (
    <div
      className={cn(
        "w-[calc(100%+1.5rem)] sm:w-[calc(100%+3rem)] lg:w-[calc(100%+4rem)] bg-background border-b mb-4 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 flex items-center sticky top-0 z-20 min-h-[65px]",
        className
      )}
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
      {backTo && (title || subtitle || Icon) && (
        <Separator orientation="vertical" className="h-6 mr-3 bg-border" />
      )}
      {(title || subtitle || Icon) && (
        <div className={cn("min-w-0 shrink-0 flex items-center gap-3", backTo && "ml-auto")}>
          {Icon && (
            <Icon className="w-5 h-5 text-primary shrink-0" strokeWidth={2} />
          )}
          <div className="flex flex-col min-w-0">
            {title && (
              <h1 className="text-lg font-semibold text-foreground truncate leading-tight tracking-tight">
                {title}
              </h1>
            )}
            {subtitle && <span className="text-xs text-muted-foreground truncate leading-tight">{subtitle}</span>}
          </div>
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
