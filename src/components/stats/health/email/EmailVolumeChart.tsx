import { Card, CardHead } from "@/components/Card";
import ColumnChart from "@/components/charts/ColumnChart";
import { TONE_VAR } from "@/components/tones";
import { useTranslation } from "@/hooks/useTranslation";
import { formatNumber } from "@/utils/numbers";
import { dayLabel } from "../metrics";
import type { EmailDayMetrics } from "./emailMetrics";

const bounced = (d: EmailDayMetrics) => d.bounced_count + d.soft_bounced_count;
/** Failed for a reason that is not a bounce: a rejection, a rendering failure,
 *  a recipient we declined to mail. */
const otherFailed = (d: EmailDayMetrics) =>
  Math.max(0, d.failed_count - bounced(d));
/** Accepted by SES but with no delivery event yet - in flight, or an event
 *  that never arrived. */
const pending = (d: EmailDayMetrics) =>
  Math.max(0, d.sent_count - d.delivered_count - bounced(d) - otherFailed(d));

/**
 * Daily volume, split by outcome.
 *
 * Stacked rather than several series, because the question is "of what I sent
 * that day, how much landed" - a composition, not a comparison. Each segment is
 * the remainder of the one above it: `status` accumulates, so a bounced message
 * also carries `failed`, and stacking the raw counts would double-count it.
 *
 * Spam reports are deliberately absent from the stack. A complaint is not an
 * outcome of delivery - the message *was* delivered, and the recipient then
 * reported it - so it belongs to neither the delivered nor the failed segment.
 * It gets its own row of numbers below instead, where it cannot be read as a
 * share of volume.
 */
export default function EmailVolumeChart({
  days,
}: {
  days: EmailDayMetrics[];
}) {
  const { translate: t } = useTranslation();

  const total = days.reduce((n, d) => n + d.sent_count, 0);
  const complaints = days.reduce((n, d) => n + d.complained_count, 0);

  return (
    <Card>
      <CardHead
        title={t("Volume")}
        note={`${formatNumber(total)} ${t("sent")}${
          complaints > 0
            ? ` · ${formatNumber(complaints)} ${t("spam reports")}`
            : ""
        }`}
      />
      <ColumnChart
        label={t("Volume")}
        rows={days}
        series={[
          {
            id: "delivered",
            label: t("Delivered"),
            value: (d) => d.delivered_count,
            color: TONE_VAR.success,
          },
          {
            id: "pending",
            label: t("No response yet"),
            value: pending,
            color: TONE_VAR.neutral,
          },
          {
            id: "bounced",
            label: t("Bounced"),
            value: bounced,
            color: TONE_VAR.destructive,
          },
          {
            id: "otherFailed",
            label: t("Other failures"),
            value: otherFailed,
            color: TONE_VAR.warning,
          },
        ]}
        format={{ type: "count" }}
        rowLabel={(d) => dayLabel(d.day)}
        emptyLabel={t("No email sent in this period.")}
      />
    </Card>
  );
}
