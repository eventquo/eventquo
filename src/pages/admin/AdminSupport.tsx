import PortalTicketsView from "@/components/support/PortalTicketsView";
import { useOrgId } from "@/hooks/useOrgId";

export default function AdminSupport() {
  const { orgId } = useOrgId();
  return <PortalTicketsView requesterRole="admin" orgId={orgId} title="Support" />;
}
