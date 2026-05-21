import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PartnerInfo } from "@/components/partner/PartnerInfoCard";

/**
 * Returns the unique list of partners whose IDs are referenced in the passed-in
 * template list (i.e. partners that the user actually sees in their template list).
 * Drives the right-hand "What is X Approved?" info card.
 */
export function usePartnerInfoForTemplates(partnerIds: (string | null | undefined)[]) {
  const [partners, setPartners] = useState<PartnerInfo[]>([]);
  const ids = Array.from(new Set(partnerIds.filter(Boolean))) as string[];
  const key = ids.sort().join(",");

  useEffect(() => {
    if (!ids.length) {
      setPartners([]);
      return;
    }
    (async () => {
      const { data } = await supabase
        .from("partners" as any)
        .select("id,name,badge_label,badge_color,info_title,info_description,info_logo_url,logo_url")
        .in("id", ids);
      setPartners(((data as unknown) as PartnerInfo[]) || []);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return partners;
}
