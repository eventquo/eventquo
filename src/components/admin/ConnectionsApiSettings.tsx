import AdminStripeIntegration from "@/pages/admin/AdminStripeIntegration";
import TwilioConnectionCard from "./TwilioConnectionCard";
import WebhookApiSettings from "./WebhookApiSettings";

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
        <div className="border-t pt-6">
          <WebhookApiSettings />
        </div>
      </div>
    </div>
  );
};

export default ConnectionsApiSettings;
