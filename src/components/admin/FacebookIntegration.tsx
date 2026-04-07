import SocialIntegrationSettings from "./SocialIntegrationSettings";
import facebookLogo from "@/assets/logos/facebook-messenger-logo.png";

const FacebookIntegration = () => (
  <SocialIntegrationSettings
    platform="facebook"
    title="Facebook Messenger"
    description="Read and respond to Facebook DMs from your Conversations hub"
    logo={facebookLogo}
    color="#1877F2"
    guideUrl="https://developers.facebook.com/docs/messenger-platform/getting-started"
  />
);

export default FacebookIntegration;
