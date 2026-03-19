import AdminStripeIntegration from "@/pages/admin/AdminStripeIntegration";
import TwilioConnectionCard from "./TwilioConnectionCard";

const ConnectionsApiSettings = () => {
  return (
    <div>
      <h1 className="text-xl font-semibold text-foreground mb-1">Connections & APIs</h1>
      <p className="text-sm text-muted-foreground mb-8">
        Connect third-party services to power payments, communication, and automations.
      </p>
      <div className="space-y-6">
        <AdminStripeIntegration />
        <TwilioConnectionCard />
      </div>
    </div>
  );
};

export default ConnectionsApiSettings;
