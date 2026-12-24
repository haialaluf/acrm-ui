import { createFileRoute, Navigate } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { useLeads } from "@/queries/useLeads";

type LeadsSearch = { view?: "board"; lead?: string };

/** Leads are worked on the contacts page. Old links end up at the same person
 *  or view there. */
export const Route = createFileRoute("/_auth/leads/")({
  validateSearch: (search: Record<string, unknown>): LeadsSearch => ({
    ...(search.view === "board" ? { view: "board" } : {}),
    ...(typeof search.lead === "string" ? { lead: search.lead } : {}),
  }),
  component: LeadsRedirect,
});

function LeadsRedirect() {
  const { view, lead: leadId } = Route.useSearch();
  const { data: leads, isPending } = useLeads();

  if (leadId && isPending) {
    return (
      <div className="h-full flex items-center justify-center">
        <LoaderCircle className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const contactId =
    leadId && leads?.find((l) => l.leadgen_id === leadId)?.contact_id;
  return contactId ? (
    <Navigate to="/contacts/$contactId" params={{ contactId }} replace />
  ) : (
    <Navigate to="/contacts" search={view ? { view } : {}} replace />
  );
}
