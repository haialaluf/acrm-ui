import type { ComponentProps } from "react";
import { Check } from "lucide-react";
import SectionHeader from "@/components/SectionHeader";

export type Step = { id: string; label: string };

/** The header of something done in order, with where you are in it. */
export default function StepsHeader({
  steps,
  current,
  onStep,
  isFree = false,
  ...header
}: ComponentProps<typeof SectionHeader> & {
  steps: Step[];
  /** Absent before the first step or after the last one. */
  current?: string;
  onStep?: (id: string) => void;
  /** Any step can be opened, not only the ones already done. */
  isFree?: boolean;
}) {
  const at = steps.findIndex((step) => step.id === current);

  return (
    <div className="shrink-0">
      <SectionHeader {...header} />
      {at >= 0 && (
        <div className="@container border-b border-border">
          <ol className="flex items-center justify-center h-[44px] px-[16px] text-[14px]">
            {steps.map(({ id, label }, i) => {
              const isCurrent = i === at;
              const isDone = i < at;
              return (
                <li
                  key={id}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`flex items-center h-full ${isCurrent ? "min-w-0" : "shrink-0"}`}
                >
                  {i > 0 && (
                    <span className="w-[8px] @min-[800px]:w-[28px] h-px mx-[3px] @min-[800px]:mx-[6px] shrink-0 bg-border" />
                  )}
                  <button
                    type="button"
                    title={label}
                    disabled={!onStep || isCurrent || !(isFree || isDone)}
                    onClick={() => onStep?.(id)}
                    className={`flex items-center min-w-0 gap-[7px] h-full px-[4px] whitespace-nowrap enabled:hover:text-foreground ${
                      isCurrent ? "font-semibold" : "text-muted-foreground"
                    }`}
                  >
                    <span
                      className={`shrink-0 w-[22px] h-[22px] rounded-full inline-flex items-center justify-center text-[13px] ${
                        isCurrent
                          ? "bg-primary text-primary-foreground"
                          : isDone
                            ? "tonal"
                            : "border border-border"
                      }`}
                    >
                      {isDone ? <Check className="w-[13px] h-[13px]" /> : i + 1}
                    </span>
                    <span
                      className={
                        isCurrent ? "truncate" : "@max-[800px]:sr-only"
                      }
                    >
                      {label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
}
