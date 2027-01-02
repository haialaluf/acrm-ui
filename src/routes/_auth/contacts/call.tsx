import { createFileRoute } from "@tanstack/react-router";
import CallWizard from "@/components/agentCalls/CallWizard";

export const Route = createFileRoute("/_auth/contacts/call")({
  component: CallWizard,
});
