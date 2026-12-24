import { useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { type TemplateData } from "@/supabase/client";
import { useTemplates, useDeleteTemplate } from "@/queries/useTemplates";
import SectionHeader from "@/components/SectionHeader";
import TemplateEditor from "@/components/TemplateEditor";
import TemplatesList from "@/components/templates/TemplatesList";

/**
 * Templates management (list / create / edit) rendered as an overlay ON TOP of
 * the bulk-send wizard, so the wizard is never unmounted. Closing the overlay
 * returns the user to exactly where they were (the "Choose a template" step)
 * with all wizard state intact - unlike navigating to the standalone
 * `/templates` or `/integrations/whatsapp/$id/templates` routes, which throw
 * the wizard away.
 */
export default function ManageTemplatesOverlay({
  organizationAddress,
  onClose,
  initialMode = "list",
}: {
  organizationAddress: string;
  onClose: () => void;
  /** Which sub-view to open on. Defaults to the templates list; pass "new" to
   *  jump straight into the create form. */
  initialMode?: "list" | "new";
}) {
  const { translate: t } = useTranslation();
  const { data: templates, isLoading } = useTemplates(organizationAddress);
  const deleteTemplate = useDeleteTemplate();

  // Which sub-view is showing. `undefined` template on "edit" never happens.
  // `root` marks a form that was opened as the overlay's entry point (i.e. the
  // wizard's "Create template" button jumped straight here) rather than reached
  // from the list - so its back arrow closes the overlay instead of dropping to
  // a list the user never saw.
  const [view, setView] = useState<
    | { mode: "list" }
    | { mode: "new"; root?: boolean }
    | { mode: "edit"; template: TemplateData }
  >(initialMode === "new" ? { mode: "new", root: true } : { mode: "list" });

  // Back arrow: from the list (or a form opened as the entry point) it closes
  // the overlay back to the wizard; from a form reached via the list it returns
  // to the list.
  const onBack = () =>
    view.mode === "list" || (view.mode === "new" && view.root)
      ? onClose()
      : setView({ mode: "list" });

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-background">
      {view.mode === "list" ? (
        <>
          <SectionHeader title={t("Templates")} onBack={onBack} />
          <TemplatesList
            templates={templates}
            isLoading={isLoading}
            onCreate={() => setView({ mode: "new" })}
            onSelect={(template) => setView({ mode: "edit", template })}
          />
        </>
      ) : (
        <TemplateEditor
          key={view.mode === "edit" ? view.template.id : "new"}
          header={
            view.mode === "edit"
              ? {
                  title: t("Edit template"),
                  onBack,
                  onDelete: (onError) =>
                    deleteTemplate.mutate(
                      { template: view.template, organizationAddress },
                      { onSuccess: () => setView({ mode: "list" }), onError },
                    ),
                  deleteLoading: deleteTemplate.isPending,
                }
              : { title: t("Create template"), onBack }
          }
          existingTemplate={view.mode === "edit" ? view.template : undefined}
          organizationAddress={organizationAddress}
          onSaved={() => setView({ mode: "list" })}
        />
      )}
    </div>
  );
}
