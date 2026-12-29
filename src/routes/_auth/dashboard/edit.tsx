import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import DashboardEditor from "@/components/dashboard/DashboardEditor";
import { DEFAULT_PERIOD } from "@/utils/dashboardPeriod";
import { parseDashboardSearch } from "@/utils/dashboardSearch";

export const Route = createFileRoute("/_auth/dashboard/edit")({
  validateSearch: parseDashboardSearch,
  component: EditDashboard,
});

function EditDashboard() {
  const search = Route.useSearch();
  // Not in the address while editing: changing it there would ask about leaving.
  const [days, setDays] = useState(search.days ?? DEFAULT_PERIOD);

  return <DashboardEditor days={days} onDaysChange={setDays} />;
}
