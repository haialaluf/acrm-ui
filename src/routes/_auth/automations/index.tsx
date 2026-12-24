import { createFileRoute } from "@tanstack/react-router";
import AutomationsList, {
  type AutomationsTab,
} from "@/components/automations/AutomationsList";

const TABS: unknown[] = ["live", "paused", "draft"] satisfies AutomationsTab[];

export const Route = createFileRoute("/_auth/automations/")({
  validateSearch: (raw: Record<string, unknown>): { tab?: AutomationsTab } => ({
    tab: TABS.includes(raw.tab) ? (raw.tab as AutomationsTab) : undefined,
  }),
  component: ListAutomations,
});

function ListAutomations() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <AutomationsList
      tab={tab}
      onTab={(next) => void navigate({ search: { tab: next }, replace: true })}
    />
  );
}
