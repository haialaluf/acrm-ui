import { useTranslation } from "@/hooks/useTranslation";
import { formatPercent } from "@/utils/numbers";

export type Change = {
  now: number;
  /** The same length of time, right before. Nothing is shown without it. */
  before: number | null | undefined;
  /** `percent` of what it was, `points` between two shares, or the plain
   *  `difference`. */
  as: "percent" | "points" | "difference";
  /** For a failure rate more is `bad`, and for some numbers it is neither. */
  more?: "good" | "bad" | "neutral";
};

/** The change against the previous period. */
export default function Delta({ now, before, as, more = "good" }: Change) {
  const { translate: t } = useTranslation();
  if (before == null || (as === "percent" && before === 0 && now !== 0)) {
    return null;
  }

  const change = now - before;
  const size = Math.abs(as === "percent" ? change / (before || 1) : change);
  const isFlat = size < (as === "difference" ? 0.01 : 0.005);
  const isUp = change > 0;
  const color =
    isFlat || more === "neutral"
      ? "text-muted-foreground"
      : isUp === (more === "good")
        ? "text-success-strong"
        : "text-destructive-strong";

  const text =
    as === "percent"
      ? formatPercent(size)
      : as === "points"
        ? `${(size * 100).toFixed(1)} ${t("pts")}`
        : size.toFixed(2);

  return (
    <span
      className={`text-[12px] whitespace-nowrap ${color}`}
      title={t("Compared with the previous period")}
    >
      {isFlat ? (
        t("flat")
      ) : (
        <>
          <span aria-hidden="true">{isUp ? "▲" : "▼"}</span>
          <span className="sr-only">{isUp ? t("Up") : t("Down")}</span> {text}
        </>
      )}
    </span>
  );
}
