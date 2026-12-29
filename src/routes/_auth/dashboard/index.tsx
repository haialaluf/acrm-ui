import { createFileRoute } from "@tanstack/react-router";
import DashboardPage from "@/components/dashboard/DashboardPage";
import { DEFAULT_PERIOD } from "@/utils/dashboardPeriod";
import { parseDashboardSearch } from "@/utils/dashboardSearch";

export const Route = createFileRoute("/_auth/dashboard/")({
  validateSearch: parseDashboardSearch,
  component: ShowDashboard,
});

function ShowDashboard() {
  const { days = DEFAULT_PERIOD } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <DashboardPage
      days={days}
      onDaysChange={(next) =>
        void navigate({ search: { days: next }, replace: true })
      }
    />
  );
}
