import type { ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import Spinner from "@/components/Spinner";
import { useTranslation } from "@/hooks/useTranslation";

export type ChartStateProps = {
  /** What the chart shows, for screen readers. */
  label: string;
  height?: number;
  /** Nothing to show yet. While refreshing, leave it off and keep the rows. */
  isLoading?: boolean;
  emptyLabel?: string;
};

/** The box of every chart: its size, and what stands there without data. */
export default function ChartFrame({
  label,
  height = 200,
  isLoading,
  isEmpty,
  emptyLabel,
  children,
}: ChartStateProps & { isEmpty: boolean; children: ReactNode }) {
  const { translate: t } = useTranslation();

  if (isLoading || isEmpty) {
    return (
      <div
        className="flex items-center justify-center text-center text-[13px] text-muted-foreground"
        style={{ height }}
        role="status"
      >
        {isLoading ? (
          <span className="appear-late">
            <Spinner size={24} />
            <span className="sr-only">{t("Loading")}</span>
          </span>
        ) : (
          (emptyLabel ?? t("No data"))
        )}
      </div>
    );
  }

  return (
    // Recharts places its text and tooltip from the left. Every chart runs that
    // way, in Hebrew too.
    <div dir="ltr" role="group" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
