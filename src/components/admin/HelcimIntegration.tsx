import PaymentProviderCard from "./PaymentProviderCard";

const HelcimIntegration = () => (
  <div>
    <h2 className="text-lg font-semibold mb-1">Helcim</h2>
    <p className="text-sm text-muted-foreground mb-4">
      Accept credit card payments through Helcim's Canadian-focused payment platform.
    </p>
    <PaymentProviderCard
      provider="helcim"
      providerLabel="Helcim"
      helpText="Enter your Helcim API token to accept payments. You can generate one in your Helcim account under Settings → API Access."
      helpUrl="https://www.helcim.com/support/article/api-access-token/"
    />
  </div>
);

export default HelcimIntegration;
