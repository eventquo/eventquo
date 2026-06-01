import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import PortalTicketsView from "@/components/support/PortalTicketsView";
import { useAuth } from "@/hooks/useAuth";

export default function PartnerSupport() {
  const { user } = useAuth();
  const [partnerId, setPartnerId] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    supabase.from("partner_users").select("partner_id").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setPartnerId(data?.partner_id ?? null));
  }, [user]);
  return <PortalTicketsView requesterRole="partner_admin" partnerId={partnerId} title="Support" />;
}
