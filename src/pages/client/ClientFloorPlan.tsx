import { useParams } from "react-router-dom";
import { ClientPortalProvider } from "@/hooks/useClientPortal";
import ClientFloorPlanView from "@/components/client/ClientFloorPlanView";

const ClientFloorPlan = () => {
  const { tripId, planId } = useParams<{ tripId: string; planId: string }>();

  if (!tripId || !planId) {
    return <div className="p-8 text-center text-muted-foreground">Invalid floor plan link</div>;
  }

  return (
    <ClientPortalProvider>
      <div className="p-4 md:p-6">
        <ClientFloorPlanView planId={planId} tripId={tripId} />
      </div>
    </ClientPortalProvider>
  );
};

export default ClientFloorPlan;
