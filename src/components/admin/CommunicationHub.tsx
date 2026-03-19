import { useState } from "react";
import { MessageSquare, Phone, Zap, History } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SmsComposerPanel from "./SmsComposerPanel";
import DialerPanel from "./DialerPanel";
import MarketingAutomations from "./MarketingAutomations";
import CommunicationLog from "./CommunicationLog";
import AdminPageHeader from "./AdminPageHeader";

const CommunicationHub = () => {
  const [activeTab, setActiveTab] = useState("sms");

  return (
    <div>
      <AdminPageHeader
        title="Communication Hub"
        subtitle="Send SMS, make calls, and manage automated messaging flows."
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="sms" className="gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" /> SMS
          </TabsTrigger>
          <TabsTrigger value="dialer" className="gap-1.5">
            <Phone className="w-3.5 h-3.5" /> Dialer
          </TabsTrigger>
          <TabsTrigger value="automations" className="gap-1.5">
            <Zap className="w-3.5 h-3.5" /> Automations
          </TabsTrigger>
          <TabsTrigger value="log" className="gap-1.5">
            <History className="w-3.5 h-3.5" /> Activity Log
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sms">
          <div className="max-w-md">
            <SmsComposerPanel />
          </div>
        </TabsContent>

        <TabsContent value="dialer">
          <div className="max-w-sm">
            <DialerPanel />
          </div>
        </TabsContent>

        <TabsContent value="automations">
          <MarketingAutomations />
        </TabsContent>

        <TabsContent value="log">
          <CommunicationLog />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CommunicationHub;
