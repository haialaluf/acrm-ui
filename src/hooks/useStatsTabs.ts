import { useAccess } from "@/hooks/useAccess";
import { useTranslation } from "@/hooks/useTranslation";
import { useWorkspace } from "@/hooks/useWorkspace";
import { useCurrentAgent } from "@/queries/useAgents";
import { isAdminRole } from "@/utils/roles";

/** Quotas and Usage count channel messages, conversation files and the
 *  agents' AI credits, so a clinic with no channel sees only its own usage. */
export function useStatsTabs() {
  const { translate: t } = useTranslation();
  const { isTherapy } = useWorkspace();
  const { allows, isResolved } = useAccess();
  const { data: agent } = useCurrentAgent();
  const showClinicUsage = isTherapy && isAdminRole(agent?.extra?.role);
  const showPlanStats = !showClinicUsage || allows("app.connected");

  return {
    isResolved: isResolved && (!isTherapy || !!agent),
    tabs: [
      { to: "/stats/quotas", label: t("Quotas"), isShown: showPlanStats },
      { to: "/stats/usage", label: t("Usage"), isShown: showPlanStats },
      {
        to: "/stats/health",
        label: t("WhatsApp account health"),
        isShown: allows("/stats/health"),
      },
      {
        to: "/stats/email",
        label: t("Email health"),
        isShown: allows("/stats/email"),
      },
      {
        to: "/stats/clinic-usage",
        label: t("Clinic usage and cost"),
        isShown: showClinicUsage,
      },
    ].filter((tab) => tab.isShown),
  };
}
