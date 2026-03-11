import AdminPageHeader from "@/components/admin/AdminPageHeader";
import UpgradeGate from "@/components/admin/UpgradeGate";
import EmailInbox from "@/components/admin/EmailInbox";

const AdminInbox = () => {
  return (
    <UpgradeGate minTier="package_two" featureName="Email Inbox">
      <div className="h-full flex flex-col -mx-3 sm:-mx-6 lg:-mx-8 -mb-3 sm:-mb-6 lg:-mb-8">
        <div className="px-3 sm:px-6 lg:px-8">
          <AdminPageHeader title="Inbox" />
        </div>
        <div className="flex-1 min-h-0 px-3 sm:px-6 lg:px-8">
          <EmailInbox />
        </div>
      </div>
    </UpgradeGate>
  );
};

export default AdminInbox;
