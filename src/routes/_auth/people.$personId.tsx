import { createFileRoute } from "@tanstack/react-router";

/** The address of an open card. The page above it draws the card. */
export const Route = createFileRoute("/_auth/people/$personId")({
  validateSearch: (search: Record<string, unknown>): { ai?: boolean } =>
    search.ai === true ? { ai: true } : {},
  component: () => null,
});
