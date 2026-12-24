import { createFileRoute } from "@tanstack/react-router";
import StatsQuotas from "@/components/stats/StatsQuotas";

export const Route = createFileRoute("/_auth/stats/quotas")({
  component: StatsQuotas,
});
