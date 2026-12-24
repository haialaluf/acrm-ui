import { createFileRoute } from "@tanstack/react-router";
import EmailHealth from "@/components/stats/health/email/EmailHealth";

export const Route = createFileRoute("/_auth/stats/email")({
  component: EmailHealth,
});
