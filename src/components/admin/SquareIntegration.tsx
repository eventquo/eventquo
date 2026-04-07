import PaymentProviderCard from "./PaymentProviderCard";

const SquareIntegration = () => (
  <div>
    <h2 className="text-lg font-semibold mb-1">Square</h2>
    <p className="text-sm text-muted-foreground mb-4">
      Accept credit card payments through Square's payment processing platform.
    </p>
    <PaymentProviderCard
      provider="square"
      providerLabel="Square"
      helpText="Enter your Square access token to accept payments. You can find this in your Square Developer Dashboard under Applications → Credentials."
      helpUrl="https://developer.squareup.com/apps"
    />
  </div>
);

export default SquareIntegration;
