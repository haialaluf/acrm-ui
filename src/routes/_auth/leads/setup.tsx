import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_auth/leads/setup")({
  beforeLoad: () => {
    throw redirect({ to: "/contacts/setup", replace: true });
  },
});
