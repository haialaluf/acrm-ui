import { createFileRoute } from "@tanstack/react-router";

/** The page above it draws the list. */
export const Route = createFileRoute("/_auth/contacts/_people/")({
  component: () => null,
});
