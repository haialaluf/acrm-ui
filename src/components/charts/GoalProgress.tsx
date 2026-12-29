import { useTranslation } from "@/hooks/useTranslation";
import { useValueFormatter } from "@/hooks/useValueFormatter";
import { formatPercent, type ValueFormat } from "@/utils/numbers";
import BarTrack from "./BarTrack";

/** How far a number is on the way to its goal. */
export default function GoalProgress({
  value,
  goal,
  format,
  color,
}: {
  value: number;
  goal: number;
  format: ValueFormat;
  color?: string;
}) {
  const { translate: t } = useTranslation();
  const { full } = useValueFormatter(format);
  const isReached = value >= goal;

  return (
    <div>
      <div className="flex items-baseline gap-x-[8px] flex-wrap mb-[10px]">
        <span className="text-[24px] leading-[30px] font-semibold">
          {full(value)}
        </span>
        <span className="text-[13px] text-muted-foreground">
          {t("out of a goal of {{1}}").replace("{{1}}", full(goal))}
        </span>
      </div>
      <BarTrack value={value} max={goal} color={color} height={12} hasTrack />
      <div className="flex justify-between gap-[12px] text-[13px] mt-[8px]">
        <span className="font-medium">
          {formatPercent(goal > 0 ? value / goal : 0)}
        </span>
        <span className="text-muted-foreground">
          {isReached
            ? t("Goal reached")
            : t("{{1}} to go").replace("{{1}}", full(goal - value))}
        </span>
      </div>
    </div>
  );
}
