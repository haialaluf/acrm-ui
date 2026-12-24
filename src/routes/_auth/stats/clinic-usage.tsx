import { createFileRoute } from "@tanstack/react-router";
import ClinicUsage from "@/components/stats/ClinicUsage";

export const Route = createFileRoute("/_auth/stats/clinic-usage")({
  component: ClinicUsage,
});
