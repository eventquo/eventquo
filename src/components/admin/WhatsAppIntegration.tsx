import SocialIntegrationSettings from "./SocialIntegrationSettings";
import whatsappLogo from "@/assets/logos/whatsapp-logo.png";

const WhatsAppIntegration = () => (
  <SocialIntegrationSettings
    platform="whatsapp"
    title="WhatsApp Business"
    description="Read and respond to WhatsApp messages from your Conversations hub"
    logo={whatsappLogo}
    color="#25D366"
    guideUrl="https://developers.facebook.com/docs/whatsapp/cloud-api/get-started"
  />
);

export default WhatsAppIntegration;
