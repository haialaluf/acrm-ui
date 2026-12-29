import { useMemo } from "react";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useLeadFlow } from "@/queries/useLeads";
import { useCurrentOrganization } from "@/queries/useOrganizations";
import { fitBlock } from "./catalog";
import { starterBlocks } from "./starter";

/** What the page shows: the organization's own blocks, else the ready-made
 *  ones. `null` while that is not known yet. */
export function useDashboardBlocks() {
  const { data: org } = useCurrentOrganization();
  const { data: flow = null, isLoading: isFlowLoading } = useLeadFlow();
  const { connected, isResolved } = useIntegrations();
  const saved = org?.extra?.dashboards?.[0]?.blocks;
  const hasMessages =
    connected.whatsapp ||
    connected.instagram ||
    connected.facebook ||
    connected.email;

  const ready = useMemo(
    () => starterBlocks(flow, hasMessages),
    [flow, hasMessages],
  );
  const blocks = useMemo(
    () => (saved ? saved.map(fitBlock) : ready),
    [saved, ready],
  );

  return {
    flow,
    ready,
    blocks: org && !isFlowLoading && isResolved ? blocks : null,
  };
}
