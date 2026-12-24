import { createFileRoute } from "@tanstack/react-router";
import IntegrationGate from "@/components/IntegrationGate";
import type { TemplateChannel } from "@/components/templates/TemplatesList";
import TemplatesPage from "@/components/templates/TemplatesPage";

// The shell gates the `/templates` prefix on this same row of the table. This
// gate is not redundant: the shell's guard is `!!activeOrgId &&`, so an account
// with no organization selected falls through to here - and lands on
// `/conversations`, which offers "Create organization", rather than on
// `/integrations`, where there is nothing yet to connect to.
export const Route = createFileRoute("/_auth/templates/")({
  validateSearch: (
    raw: Record<string, unknown>,
  ): { channel?: TemplateChannel; template?: string } => ({
    channel:
      raw.channel === "whatsapp" || raw.channel === "email"
        ? raw.channel
        : undefined,
    template: typeof raw.template === "string" ? raw.template : undefined,
  }),
  component: () => (
    <IntegrationGate surface="/templates">
      <Templates />
    </IntegrationGate>
  ),
});

function Templates() {
  const { channel, template } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <TemplatesPage
      channel={channel}
      templateId={template}
      onChannel={(next) =>
        void navigate({ search: { channel: next }, replace: true })
      }
      onOpen={(on, id) =>
        void navigate({
          search: { channel: on, template: id ?? undefined },
          // Back returns to the list, not through every one looked at.
          replace: !!id && !!template,
        })
      }
    />
  );
}
