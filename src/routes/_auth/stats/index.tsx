import { createFileRoute } from "@tanstack/react-router";

// The layout sends this address to the first tab.
export const Route = createFileRoute("/_auth/stats/")({
  component: () => null,
});
