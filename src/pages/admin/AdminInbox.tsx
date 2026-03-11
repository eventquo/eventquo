import { useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import EmailInbox from "@/components/admin/EmailInbox";
import EmailActivityLog from "@/components/admin/EmailActivityLog";
import { Mail, Activity } from "lucide-react";

const AdminInbox = () => {
  const [tab, setTab] = useState<"inbox" | "activity">("inbox");

  return (
    <UpgradeGate minTier="package_two" featureName="Email Inbox">
      <div className="h-full flex flex-col -mx-3 sm:-mx-6 lg:-mx-8 -mb-3 sm:-mb-6 lg:-mb-8">
        <div className="px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <AdminPageHeader title="Inbox" />
            <div className="flex rounded-lg border border-border overflow-hidden">
              <button
                onClick={() => setTab("inbox")}
                className={`px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  tab === "inbox"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted"
                }`}
              >
                <Mail className="w-3.5 h-3.5" /> Inbox
              </button>
              <button
                onClick={() => setTab("activity")}
                className={`px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  tab === "activity"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted"
                }`}
              >
                <Activity className="w-3.5 h-3.5" /> Activity Log
              </button>
            </div>
          </div>
        </div>
        <div className="flex-1 min-h-0 px-3 sm:px-6 lg:px-8">
          {tab === "inbox" ? <EmailInbox /> : (
            <div className="h-full rounded-xl border bg-card overflow-hidden">
              <EmailActivityLog />
            </div>
          )}
        </div>
      </div>
    </UpgradeGate>
  );
};

export default AdminInbox;
