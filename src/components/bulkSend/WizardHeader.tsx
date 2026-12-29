import type { ReactNode } from "react";
import StepsHeader from "@/components/builder/StepsHeader";
import { useTranslation } from "@/hooks/useTranslation";
import type { Stage } from "./types";

/** What every step's header says, whichever way forward it adds to it. */
export type WizardPlace = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  stage: Stage;
  onStep?: (stage: Stage) => void;
};

export default function WizardHeader({
  stage,
  onStep,
  action,
  ...header
}: WizardPlace & { action?: ReactNode }) {
  const { translate: t } = useTranslation();

  return (
    <StepsHeader
      {...header}
      hideBackButton={!header.onBack}
      action={action}
      steps={[
        { id: "template", label: t("Template") },
        { id: "recipients", label: t("Recipients") },
        { id: "variables", label: t("Details") },
        { id: "review", label: t("Summary") },
      ]}
      current={stage}
      onStep={onStep && ((id) => onStep(id as Stage))}
    />
  );
}
