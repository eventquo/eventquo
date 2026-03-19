import CommunicationHub from "@/components/admin/CommunicationHub";
import { useOrgAddons } from "@/hooks/useOrgAddons";
import { useNavigate } from "react-router-dom";
import { Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

const AdminCommunicationHub = () => {
  const { addons, loading } = useOrgAddons();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading…
      </div>
    );
  }

  if (!addons.communication_hub) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
          <Lock className="w-7 h-7 text-muted-foreground" />
        </div>
        <h2 className="text-lg font-semibold text-foreground mb-2">Communication Hub</h2>
        <p className="text-sm text-muted-foreground max-w-md mb-6">
          Unlock integrated calling, SMS, and automated messaging flows for $7.99/mo. Subscribe in Settings → Add-ons.
        </p>
        <Button onClick={() => navigate("/admin/settings?section=addons")}>
          View Add-ons
        </Button>
      </div>
    );
  }

  return <CommunicationHub />;
};

export default AdminCommunicationHub;
