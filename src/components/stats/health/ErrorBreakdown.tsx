import { Card, CardHead } from "@/components/Card";
import RankedBars from "@/components/charts/RankedBars";
import Ltr from "@/components/Ltr";
import { TONE_VAR } from "@/components/tones";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber } from "@/utils/numbers";
import { errorMeta } from "./errorCodes";
import type { MetricsAggregate } from "./metrics";

/**
 * Why messages failed, biggest cause first.
 *
 * The count matters less than the mix: 200 failures that are all 131047
 * (expired window) is a scheduling bug, while 200 that are all 131049 is Meta
 * throttling you - opposite problems with opposite fixes.
 */
export default function ErrorBreakdown({
  aggregate,
}: {
  aggregate: MetricsAggregate;
}) {
  const { translate: t } = useTranslation();

  const errors = Object.entries(aggregate.errors);
  if (!errors.length) return null;

  const total = errors.reduce((sum, [, n]) => sum + n, 0);

  return (
    <Card>
      <CardHead
        title={t("Why messages failed")}
        note={`${formatNumber(total)} ${t("failures in this window")}`}
      />
      <RankedBars
        label={t("Why messages failed")}
        rows={errors.map(([code, count]) => {
          const meta = errorMeta(code);
          return {
            id: code,
            label: t(meta.title),
            value: count,
            badge: (
              <Ltr className="text-[12px] shrink-0 rounded-[6px] px-[8px] py-[3px] bg-muted text-muted-foreground font-mono">
                {code}
              </Ltr>
            ),
            note: t(meta.hint),
          };
        })}
        format={{ type: "count" }}
        max={Infinity}
        color={TONE_VAR.destructive}
        hasShare
      />
    </Card>
  );
}
