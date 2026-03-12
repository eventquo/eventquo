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
        "bg-background border-b mb-4 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 flex flex-col justify-center " +
        (isDetail ? "py-3" : tabs ? "pt-2.5 pb-1" : "py-2.5")
      }
    >
      {backTo && (
        <Link
          to={backTo}
          className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-1.5 transition-colors w-fit"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          {backLabel || "Back"}
        </Link>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-2 sm:gap-4">
        <div className="min-w-0">
          <h1 className={isDetail ? "text-xl font-semibold text-foreground truncate" : "text-lg font-semibold text-foreground truncate"}>
            {title}
          </h1>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5 truncate">{subtitle}</p>}
        </div>
        {children && <div className="flex items-center gap-2 flex-wrap shrink-0">{children}</div>}
      </div>
      {tabs && (
        <div className="hidden lg:flex items-center justify-center w-full pt-1.5 pb-0.5">
          {tabs}
        </div>
      )}
    </div>
  );
};

export default AdminPageHeader;
