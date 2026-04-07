import SocialIntegrationSettings from "./SocialIntegrationSettings";
import instagramLogo from "@/assets/logos/instagram-logo.png";

const InstagramIntegration = () => (
  <SocialIntegrationSettings
    platform="instagram"
    title="Instagram DMs"
    description="Read and respond to Instagram DMs from your Conversations hub"
    logo={instagramLogo}
    color="#E1306C"
    guideUrl="https://developers.facebook.com/docs/instagram-messaging"
  />
);

export default InstagramIntegration;
