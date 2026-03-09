import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

interface AdminPageHeaderProps {
  title: string;
  subtitle?: string;
  children?: ReactNode;
  backTo?: string;
  backLabel?: string;
}

const AdminPageHeader = ({ title, subtitle, children, backTo, backLabel }: AdminPageHeaderProps) => {
  return (
    <div className="bg-background border-b mb-6 -mx-3 sm:-mx-6 lg:-mx-8 px-3 sm:px-6 lg:px-8 flex flex-col justify-center" style={{ minHeight: 88 }}>
      {backTo && (
        <Link
          to={backTo}
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mb-1 -mt-1 transition-colors"
        >
          <ArrowLeft className="w-3 h-3" />
          {backLabel || "Back"}
        </Link>
      )}
      <div className="flex items-center justify-between w-full">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {children && <div className="flex items-center gap-2 flex-wrap">{children}</div>}
      </div>
    </div>
  );
};

export default AdminPageHeader;
