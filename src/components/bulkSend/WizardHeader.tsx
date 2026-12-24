import type { ReactNode } from "react";
import { Check } from "lucide-react";
import SectionHeader from "@/components/SectionHeader";
import { useTranslation } from "@/hooks/useTranslation";

/** What every step's header says, whichever way forward it adds to it. */
export type WizardPlace = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  /** Counted from one. Absent once the sending has begun. */
  step?: number;
};

export default function WizardHeader({
  step,
  action,
  ...header
}: WizardPlace & { action?: ReactNode }) {
  const { translate: t } = useTranslation();
  const steps = [t("Template"), t("Recipients"), t("Details"), t("Summary")];

  return (
    <div className="shrink-0">
      <SectionHeader
        {...header}
        hideBackButton={!header.onBack}
        action={action}
      />
      {step && (
        <ol className="flex items-center justify-center gap-[10px] h-[45px] px-[20px] border-b border-border text-[14px]">
          {steps.map((name, i) => {
            const n = i + 1;
            const isCurrent = n === step;
            const isDone = n < step;
            return (
              <li
                key={name}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex items-center gap-[7px] min-w-0 ${isCurrent ? "font-semibold" : "text-muted-foreground"}`}
              >
                {i > 0 && (
                  <span className="w-[12px] md:w-[28px] h-px me-[3px] bg-border" />
                )}
                <span
                  className={`shrink-0 w-[22px] h-[22px] rounded-full inline-flex items-center justify-center text-[13px] ${
                    isCurrent
                      ? "bg-primary text-primary-foreground"
                      : isDone
                        ? "tonal"
                        : "border border-border"
                  }`}
                >
                  {isDone ? <Check className="w-[13px] h-[13px]" /> : n}
                </span>
                <span className={isCurrent ? "truncate" : "max-md:sr-only"}>
                  {name}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
