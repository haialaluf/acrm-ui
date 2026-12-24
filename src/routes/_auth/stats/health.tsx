import { createFileRoute } from "@tanstack/react-router";
import AccountHealth from "@/components/stats/health/AccountHealth";

export const Route = createFileRoute("/_auth/stats/health")({
  component: AccountHealth,
});
