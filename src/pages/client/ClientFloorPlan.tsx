import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { ClientPortalProvider } from "@/hooks/useClientPortal";
import ClientFloorPlanView from "@/components/client/ClientFloorPlanView";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

const ClientFloorPlan = () => {
  const { tripId, planId } = useParams<{ tripId: string; planId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isPreview = searchParams.get("preview") === "1";

  if (!tripId || !planId) {
    return <div className="p-8 text-center text-muted-foreground">Invalid floor plan link</div>;
  }

  const backPath = isPreview ? "/admin" : "/portal/guests";

  return (
    <ClientPortalProvider>
      <div className="p-4 md:p-6">
        <div className="mb-3">
          <Button variant="ghost" size="sm" onClick={() => navigate(backPath)} className="gap-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
        </div>
        <ClientFloorPlanView planId={planId} tripId={tripId} />
      </div>
    </ClientPortalProvider>
  );
};

export default ClientFloorPlan;
