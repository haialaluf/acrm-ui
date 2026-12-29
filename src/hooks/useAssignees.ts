import { useMemo } from "react";
import { useCurrentAgent, useCurrentAgents } from "@/queries/useAgents";
import { useCurrentOrganization } from "@/queries/useOrganizations";
import type { AgentRow, AIAgentRow } from "@/supabase/client";
import { organizationDefaultAgent } from "@/utils/ConversationUtils";
import { isAdminRole, isGhost } from "@/utils/roles";

/** Who contacts can be assigned to, and who that is for a given contact. */
export function useAssignees() {
  const { data: agents } = useCurrentAgents();
  const { data: org } = useCurrentOrganization();
  const { data: me } = useCurrentAgent();

  return useMemo(() => {
    const team = (agents ?? []).filter(
      (a) =>
        !a.ai &&
        !isGhost(a.extra?.role) &&
        a.extra?.invitation?.status !== "pending",
    );
    const customerAgents = (agents ?? []).filter(
      (a): a is AIAgentRow => a.ai && a.kind === "customer_facing",
    );
    const active: AgentRow[] = customerAgents.filter(
      (a) => a.extra?.mode !== "inactive",
    );

    const defaultId = org?.extra?.default_agent_id;
    /** Undefined when new contacts are assigned to no one. */
    const fallback: AgentRow | undefined =
      (agents ?? []).find((a) => !a.ai && a.id === defaultId) ??
      organizationDefaultAgent(customerAgents, org?.extra);

    // An AI agent that was turned off answers no one, so its contacts go back
    // to the default, as they do in agent-client.
    const byId = new Map(
      (agents ?? [])
        .filter((a) => !a.ai || active.includes(a))
        .map((a) => [a.id, a]),
    );

    return {
      isLoaded: !!agents && !!org && !!me,
      isAdmin: isAdminRole(me?.extra?.role),
      me,
      team,
      aiAgents: active,
      /** Turned off ones included. */
      customerAgents,
      fallback,
      assigneeOf: (assignedTo: string | null | undefined) =>
        (assignedTo ? byId.get(assignedTo) : undefined) ?? fallback,
    };
  }, [agents, org, me]);
}
