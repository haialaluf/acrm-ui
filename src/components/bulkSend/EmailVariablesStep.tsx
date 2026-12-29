import HeaderButton from "@/components/HeaderButton";
import WithPreview from "@/components/WithPreview";
import MissingList from "@/components/builder/MissingList";
import EmailPreviewFrame from "@/components/emailTemplate/EmailPreviewFrame";
import EmailVarsEditor from "@/components/templateFill/EmailVarsEditor";
import { useTranslation } from "@/hooks/useTranslation";
import type { EmailTemplateExtra, EmailTemplateRow } from "@/supabase/client";

import WizardHeader, { type WizardPlace } from "./WizardHeader";
import {
  applyEmailOverrides,
  type EmailVarOverrides,
  unfilledEmailVars,
} from "./types";

/**
 * Step 3, email - confirm the template's variable bindings and set this send's
 * fallbacks.
 *
 * A sibling of `VariablesStep` rather than a branch inside it, for the reason
 * `EmailTemplatesList` is a sibling of `TemplatesList`: the two share a shell
 * and nothing else. Why email confirms where WhatsApp collects is explained on
 * `EmailVarsEditor`, which is the whole body of this step and is shared with the
 * automation editor's send-email step.
 */
export default function EmailVariablesStep({
  place,
  template,
  overrides,
  setOverrides,
  onNext,
}: {
  place: WizardPlace;
  template: EmailTemplateRow;
  overrides: EmailVarOverrides;
  setOverrides: (next: EmailVarOverrides) => void;
  onNext: () => void;
}) {
  const { translate: t } = useTranslation();

  const unfilled = unfilledEmailVars(template.variables, overrides);

  return (
    <>
      <WizardHeader
        {...place}
        action={
          <HeaderButton
            label={t("Continue")}
            onClick={onNext}
            invalid={unfilled.length > 0}
          />
        }
      />
      <WithPreview
        preview={
          <div className="p-[14px]">
            <EmailPreviewFrame
              html={template.html ?? ""}
              subject={template.subject}
              preheader={template.preheader}
              variables={applyEmailOverrides(template.variables, overrides)}
              dir={(template.extra as EmailTemplateExtra | null)?.dir ?? "ltr"}
              className="h-[60vh]"
            />
          </div>
        }
      >
        <EmailVarsEditor
          variables={template.variables}
          html={template.html ?? ""}
          overrides={overrides}
          setOverrides={setOverrides}
          emptyLabel={t("This template has no variables - nothing to fill in.")}
        />
        {unfilled.length > 0 && (
          <MissingList
            className="mt-[12px]"
            items={[
              {
                text: `${t("Fill in")} ${unfilled.map((n) => `{{${n}}}`).join(", ")} - ${t("a custom slot left empty is a gap in every copy.")}`,
              },
            ]}
          />
        )}
      </WithPreview>
    </>
  );
}
