import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  children?: ReactNode;
  backTo?: string;
  backLabel?: string;
  tabs?: ReactNode;
}

const AdminPageHeader = ({ title, subtitle, children, backTo, backLabel, tabs }: AdminPageHeaderProps) => {
  const isDetail = !!backTo;

  return (
    <div
      className={
        "bg-background border-b mb-4 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 flex items-center sticky top-0 z-20 " +
        (isDetail ? "h-auto min-h-[3.5rem] py-2" : "h-16")
      }
    >
      {backTo && (
        <Link
          to={backTo}
          className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mr-3 transition-colors shrink-0"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {backLabel || "Back"}
        </Link>
      )}
      <div className="min-w-0 shrink-0">
        <h1 className={isDetail ? "text-lg font-semibold text-foreground truncate" : "text-base font-semibold text-foreground truncate"}>
          {title}
        </h1>
        {subtitle && <p className="text-[11px] text-muted-foreground truncate leading-tight">{subtitle}</p>}
      </div>
      {tabs && (
        <div className="hidden lg:flex items-center ml-4 shrink-0">
          {tabs}
        </div>
      )}
      <div className="flex-1 min-w-2" />
      {children && <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto overflow-visible max-w-[60vw] sm:max-w-none scrollbar-hide">{children}</div>}
    </div>
  );
};

export default AdminPageHeader;
