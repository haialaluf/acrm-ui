import { createFileRoute } from "@tanstack/react-router";

/** The page above it draws the report in the list's place. */
export const Route = createFileRoute(
  "/_auth/contacts/_people/$contactId/reports/$reportId",
)({
  validateSearch: (search: Record<string, unknown>): { line?: number } => {
    const line = Number(search.line);
    return Number.isInteger(line) && line > 0 ? { line } : {};
  },
  component: () => null,
});
