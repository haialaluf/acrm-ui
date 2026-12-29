import { Card, CardHead } from "@/components/Card";
import ColumnChart from "@/components/charts/ColumnChart";
import { TONE_VAR } from "@/components/tones";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber, formatPercent } from "@/utils/numbers";
import { COLD_RATIO_CRITICAL, COLD_RATIO_WARN } from "./healthState";
import type { DayMetrics } from "./metrics";
import { dayLabel } from "./metrics";

const columnColor = ({ cold_recipient_ratio: ratio }: DayMetrics) =>
  ratio > COLD_RATIO_CRITICAL
    ? TONE_VAR.destructive
    : ratio > COLD_RATIO_WARN
      ? TONE_VAR.warning
      : TONE_VAR.success;

/**
 * Share of each day's recipients who never messaged this number first.
 *
 * The single metric that best predicts a lock, which is why it gets its own
 * chart rather than a tile: what matters is whether the *trend* is crossing the
 * safe line, not today's value.
 */
export default function ColdChart({ days }: { days: DayMetrics[] }) {
  const { translate: t } = useTranslation();
  const warn = formatPercent(COLD_RATIO_WARN);
  const critical = formatPercent(COLD_RATIO_CRITICAL);

  return (
    <Card>
      <CardHead
        title={t("Cold recipients")}
        note={t("Share of each day's recipients who never messaged you first")}
      />
      <ColumnChart
        label={t("Cold recipients")}
        height={160}
        rows={days}
        series={[
          {
            id: "cold",
            label: t("Cold recipients"),
            value: (d) => d.cold_recipient_ratio,
          },
        ]}
        format={{ type: "percent" }}
        rowLabel={(d) => dayLabel(d.day)}
        rowDetails={(d) =>
          `${formatNumber(d.cold_recipient_count)} ${t("of")} ${formatNumber(d.recipient_count)} ${t("recipients")}`
        }
        columnColor={columnColor}
        reference={{ value: COLD_RATIO_WARN, label: t("Safe up to") }}
        minTop={0.6}
        legend={[
          { label: `${t("Up to")} ${warn}`, color: TONE_VAR.success },
          { label: `${warn}-${critical}`, color: TONE_VAR.warning },
          { label: `${t("Above")} ${critical}`, color: TONE_VAR.destructive },
        ]}
        emptyLabel={t("No recipients in this window")}
      />
    </Card>
  );
}
