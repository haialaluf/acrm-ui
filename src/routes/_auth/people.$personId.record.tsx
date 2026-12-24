import { createFileRoute } from "@tanstack/react-router";

/** The page above it draws the recording in the list's place. */
export const Route = createFileRoute("/_auth/people/$personId/record")({
  component: () => null,
});
