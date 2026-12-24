import { createFileRoute } from "@tanstack/react-router";

/** The address of an open batch. The page above it draws it. */
export const Route = createFileRoute("/_auth/broadcasts/$batchKey")({
  component: () => null,
});
