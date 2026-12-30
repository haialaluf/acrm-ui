import { useMemo } from "react";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useHasLeads, useLeadFlow } from "@/queries/useLeads";
import { useCurrentOrganization } from "@/queries/useOrganizations";
import { fitBlock } from "./catalog";
import { starterBlocks } from "./starter";

/** The read rate, which was too inaccurate and slow to keep. A dashboard saved
 *  with it goes on without it. */
const REMOVED_MEASURE = "read_rate";

/** What the page shows: the organization's own blocks, else the ready-made
 *  ones. `null` while that is not known yet. */
export function useDashboardBlocks() {
  const { data: org } = useCurrentOrganization();
  const { data: flow = null, isLoading: isFlowLoading } = useLeadFlow();
  const { data: hasLeads = false, isLoading: isLeadsLoading } = useHasLeads(
    !isFlowLoading && !flow,
  );
  const { connected, isResolved } = useIntegrations();
  const saved = org?.extra?.dashboards?.[0]?.blocks;
  const hasMessages =
    connected.whatsapp ||
    connected.instagram ||
    connected.facebook ||
    connected.email;

  const ready = useMemo(
    () => starterBlocks(flow, hasLeads, hasMessages),
    [flow, hasLeads, hasMessages],
  );
  const blocks = useMemo(
    () =>
      saved
        ? saved.filter((b) => b.measure !== REMOVED_MEASURE).map(fitBlock)
        : ready,
    [saved, ready],
  );

  return {
    flow,
    ready,
    blocks:
      org && !isFlowLoading && !isLeadsLoading && isResolved ? blocks : null,
  };
}
