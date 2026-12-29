import PageLoader from "@/components/PageLoader";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "@/hooks/useTranslation";
import TemplateEditor from "@/components/TemplateEditor";
import { useTemplates, useDeleteTemplate } from "@/queries/useTemplates";

export const Route = createFileRoute(
  "/_auth/integrations/whatsapp/$orgAddressId/templates/$templateId",
)({
  component: EditTemplate,
});

function EditTemplate() {
  const { translate: t } = useTranslation();
  const navigate = useNavigate();
  const { orgAddressId, templateId } = Route.useParams();

  const { data: templates, isLoading } = useTemplates(orgAddressId);
  const deleteTemplate = useDeleteTemplate();

  if (isLoading) {
    return <PageLoader />;
  }

  const template = templates?.find((t) => t.id === templateId);

  if (!template) {
    return (
      <div className="p-4 text-muted-foreground">{t("Template not found")}</div>
    );
  }

  return (
    <TemplateEditor
      header={{
        title: t("Edit template"),
        onDelete: (onError) => {
          deleteTemplate.mutate(
            { template, organizationAddress: orgAddressId },
            {
              onSuccess: () =>
                navigate({
                  to: "..",
                  hash: (prevHash) => prevHash!,
                  ignoreBlocker: true,
                }),
              onError,
            },
          );
        },
        deleteLoading: deleteTemplate.isPending,
      }}
      existingTemplate={template}
      organizationAddress={orgAddressId}
    />
  );
}
